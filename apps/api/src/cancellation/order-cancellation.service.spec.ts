import {describe,it,expect,vi,afterEach} from 'vitest';
vi.mock('../prisma/prisma.service.js',()=>({PrismaService:class{}}));
vi.mock('../auth/auth.service.js',()=>({AuthService:class{}}));
vi.mock('../realtime/realtime.gateway.js',()=>({RealtimeGateway:class{}}));
import {OrderCancellationService} from './order-cancellation.service.js';
function fixture(){
 const order:any={id:'o',customerId:'u',courierId:'c',adminDeletedAt:null,status:'COURIER_ASSIGNED',paymentStatus:'PAID',paidAt:new Date(Date.now()-300000),createdAt:new Date(),subtotal:45,deliveryFee:16,total:61,storeCreditUsed:0,refundedTotal:0,creditedTotal:0,stripePaymentIntentId:'pi',items:[{total:45}],cancellation:null};let record:any=null;const credits:any[]=[],driver:any[]=[];
 const db:any={$queryRawUnsafe:vi.fn().mockResolvedValue([]),$queryRaw:vi.fn().mockResolvedValue([]),order:{findFirst:vi.fn(async({where}:any)=>where.customerId===undefined?(order.status==='CANCELED'?null:order):order),findUnique:vi.fn(async()=>order),update:vi.fn(async({data}:any)=>{for(const [key,value]of Object.entries(data)){order[key]=value&&typeof value==='object'&&'increment'in value?(order[key]??0)+(value as any).increment:value;}return order;})},deliveryOffer:{findFirst:vi.fn(async({where}:any)=>where.status==='ACCEPTED'?{id:'offer'}:null),findMany:vi.fn(async()=>[]),updateMany:vi.fn().mockResolvedValue({count:1})},courierProfile:{findUnique:vi.fn().mockResolvedValue({id:'c',isOnline:true,userId:'driver'}),update:vi.fn()},dispatchEvent:{findFirst:vi.fn().mockResolvedValue(null)},orderItem:{count:vi.fn().mockResolvedValue(0)},orderCancellation:{findFirst:vi.fn(async()=>record&&['PENDING_VERIFICATION','CHECK_PICKUP', 'REQUIRED','IN_TRANSIT','ARRIVED'].includes(record.returnStatus)?record:null),findUnique:vi.fn(async()=>record),create:vi.fn(async({data}:any)=>{record={id:'cancel',status:'PENDING',refundAttempt:0,...data};order.cancellation=record;return record}),update:vi.fn(async({data}:any)=>Object.assign(record,data)),updateMany:vi.fn(async({data,where}:any)=>{if(where.status&&record.status!==where.status)return {count:0};Object.assign(record,data);return {count:1}})},customerCreditEntry:{findUnique:vi.fn(async({where}:any)=>credits.find(entry=>entry.idempotencyKey===where.idempotencyKey)??null),upsert:vi.fn(async({create}:any)=>{credits.push(create);return create})},courierLedgerEntry:{upsert:vi.fn(async({create}:any)=>{const previous=driver.find(entry=>entry.idempotencyKey===create.idempotencyKey);if(previous)return previous;driver.push(create);return create})}};
 db.courierLedgerEntry.findFirst=vi.fn(async()=>driver[0]??null);
 db.$transaction=async(fn:any)=>fn(db);const auth:any={authenticate:vi.fn().mockResolvedValue({id:'u',role:'CUSTOMER'})};const rt:any={emitOrderUpdated:vi.fn(),emitToUser:vi.fn(),emitToRole:vi.fn(),emitToCourier:vi.fn()};const service=new OrderCancellationService(db,auth,rt);const realProcess=service.process.bind(service);service.process=vi.fn().mockResolvedValue(undefined);
 return{db,order,auth,rt,service,realProcess,credits,driver,get record(){return record;}};
}
afterEach(()=>{vi.unstubAllGlobals();vi.unstubAllEnvs();});
async function cancel(f:ReturnType<typeof fixture>){const q:any=await f.service.quote('o','token');return f.service.cancel('o',{reason:'Mudei de ideia',expectedFee:q.fee,expectedCashRefund:q.cashRefund,expectedCreditRefund:q.creditRefund},'token');}
async function confirmNoPickup(f:ReturnType<typeof fixture>){f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});return f.service.reviewPickup('cancel','NO_PICKUP_CONFIRMED');}
describe('Cancelamento integrado',()=>{
 it('não libera o repasse no retorno mesmo quando o estorno financeiro já concluiu',async()=>{const f=fixture();f.order.status='OUT_FOR_DELIVERY';f.order.total=0;f.order.storeCreditUsed=61;await cancel(f);expect(f.driver).toHaveLength(0);await f.realProcess('cancel');expect(f.record.status).toBe('COMPLETED');expect(f.driver).toHaveLength(0);expect(f.credits[0].amount).toBe(45);f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});await f.service.returnStep('cancel','IN_TRANSIT');await f.service.returnStep('cancel','ARRIVED');expect(f.driver).toHaveLength(0);f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});await f.service.returnStep('cancel','CONFIRMED');expect(f.driver[0].amount).toBe(16);await f.realProcess('cancel');expect(f.driver).toHaveLength(1);});

 it('não permite confirmar antes da chegada nem outro motoboy iniciar o retorno',async()=>{const f=fixture();f.order.status='OUT_FOR_DELIVERY';await cancel(f);f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});await expect(f.service.returnStep('cancel','CONFIRMED')).rejects.toThrow();f.auth.authenticate.mockResolvedValue({id:'other',role:'COURIER'});f.db.courierProfile.findUnique.mockResolvedValue({id:'other'});await expect(f.service.returnStep('cancel','IN_TRANSIT')).rejects.toThrow();expect(f.record.returnStatus).toBe('REQUIRED');});

 it('após coleta retém 100%, mantém ocupado e só encerra retorno com confirmação Admin',async()=>{const f=fixture();f.order.status='PICKED_UP';await cancel(f);expect(f.record).toMatchObject({fee:16,cashRefund:45,returnStatus:'REQUIRED'});expect(f.db.courierProfile.update).toHaveBeenCalledWith({where:{id:'c'},data:{presenceStatus:'DELIVERING',availableSince:null}});f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});await expect(f.service.returnStep('cancel','CONFIRMED')).rejects.toThrow();await f.service.returnStep('cancel','IN_TRANSIT');await f.service.returnStep('cancel','ARRIVED');expect(f.record.returnStatus).toBe('ARRIVED');expect(f.driver).toHaveLength(0);f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});await f.service.returnStep('cancel','CONFIRMED');expect(f.record.returnStatus).toBe('CONFIRMED');expect(f.driver).toHaveLength(1);expect(f.driver[0].amount).toBe(16);await f.service.returnStep('cancel','CONFIRMED');expect(f.driver).toHaveLength(1);expect(f.db.courierProfile.update).toHaveBeenLastCalledWith(expect.objectContaining({data:expect.objectContaining({presenceStatus:'AVAILABLE'})}));});

 it('devolve a parcela voucher imediatamente mesmo se o Stripe falhar, sem duplicar valores',async()=>{const f=fixture();f.order.total=11;f.order.storeCreditUsed=50;f.order.items[0].storeCreditShare=45;await cancel(f);expect(f.credits).toHaveLength(1);expect(f.credits[0].amount).toBe(50);expect(f.order.creditedTotal).toBe(50);expect(f.record.cashRefund).toBe(3);vi.stubEnv('STRIPE_SECRET_KEY','test');vi.stubGlobal('fetch',vi.fn().mockRejectedValue(new Error('offline')));await expect(f.realProcess('cancel')).rejects.toThrow();expect(f.credits).toHaveLength(1);expect(f.order.creditedTotal).toBe(50);expect(f.order.refundedTotal).toBe(0);vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({id:'re',amount:300,currency:'brl',payment_intent:'pi',status:'succeeded'})}));await f.realProcess('cancel');expect(f.order.refundedTotal).toBe(3);expect(f.order.creditedTotal).toBe(50);expect(f.driver).toHaveLength(0);await confirmNoPickup(f);expect(f.driver).toHaveLength(1);expect(f.driver[0].amount).toBe(8);});

 it('sem aceite devolve tudo, sem crédito de taxa',async()=>{const f=fixture();f.order.paidAt=new Date();f.order.courierId=null;await cancel(f);expect(f.record).toMatchObject({fee:0,cashRefund:61,creditRefund:0});expect(f.driver).toHaveLength(0);});
 it('retém metade da entrega até o Admin confirmar a ausência de retirada',async()=>{const f=fixture();await cancel(f);expect(f.record.returnStatus).toBe('PENDING_VERIFICATION');expect(f.driver).toHaveLength(0);expect(f.rt.emitToCourier).not.toHaveBeenCalledWith('c','wallet.updated',{orderId:'o'});expect(f.order.refundedTotal).toBe(0);await confirmNoPickup(f);expect(f.driver[0]).toMatchObject({amount:8,metadata:{kind:'ORDER_CANCELLATION'}});expect(f.rt.emitToCourier).toHaveBeenCalledWith('c','wallet.updated',{orderId:'o'});await confirmNoPickup(f);expect(f.driver).toHaveLength(1);});

 it('interrompe entrega e ofertas, libera presença sem mudar preferência e é idempotente',async()=>{const f=fixture();await cancel(f);expect(f.order).toMatchObject({status:'CANCELED',activeOfferId:null,fulfillmentHold:true});expect(f.db.deliveryOffer.updateMany).toHaveBeenCalled();expect(f.db.courierProfile.update).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({presenceStatus:'DELIVERING'})}));await confirmNoPickup(f);expect(f.db.courierProfile.update).toHaveBeenCalledWith(expect.objectContaining({data:expect.objectContaining({presenceStatus:'AVAILABLE'})}));f.auth.authenticate.mockResolvedValue({id:'u',role:'CUSTOMER'});await f.service.cancel('o',{reason:'Mudei de ideia',expectedFee:8,expectedCashRefund:53,expectedCreditRefund:0},'token');expect(f.db.orderCancellation.create).toHaveBeenCalledTimes(1);});
 it('bloqueia outro cliente, role indevida e pedido concluído',async()=>{const f=fixture();f.db.order.findFirst.mockResolvedValue(null);await expect(cancel(f)).rejects.toThrow();const other=fixture();other.auth.authenticate.mockResolvedValue({role:'COURIER'});await expect(other.service.quote('o')).rejects.toThrow();const delivered=fixture();delivered.order.deliveredAt=new Date();await expect(cancel(delivered)).rejects.toThrow();expect(delivered.db.orderCancellation.create).not.toHaveBeenCalled();});
 it('exige nova confirmação se a taxa muda entre revisão e envio',async()=>{const f=fixture();f.order.paidAt=new Date();const q:any=await f.service.quote('o');f.order.status='PICKED_UP';await expect(f.service.cancel('o',{reason:'Mudei de ideia',expectedFee:q.fee,expectedCashRefund:q.cashRefund,expectedCreditRefund:q.creditRefund})).rejects.toThrow('atualizados');expect(f.db.orderCancellation.create).not.toHaveBeenCalled();});
 it('devolve saldo e credita o motoboy uma única vez sem Stripe em compra integral com saldo',async()=>{const f=fixture();f.order.total=0;f.order.storeCreditUsed=61;f.order.items[0].storeCreditShare=45;await cancel(f);const fetch=vi.fn();vi.stubGlobal('fetch',fetch);await f.realProcess('cancel');await f.realProcess('cancel');expect(fetch).not.toHaveBeenCalled();expect(f.credits[0]).toMatchObject({amount:53,idempotencyKey:'cancel:cancel:credit'});expect(f.driver).toHaveLength(0);await confirmNoPickup(f);expect(f.driver[0]).toMatchObject({amount:8,type:'ADJUSTMENT_CREDIT',idempotencyKey:'cancel:cancel:courier'});expect(f.credits).toHaveLength(1);expect(f.driver).toHaveLength(1);expect(f.record.status).toBe('COMPLETED');expect(f.order.paymentStatus).toBe('PARTIALLY_REFUNDED');});
 it('confere reembolso Stripe e usa chave persistente sem repetir repasse',async()=>{const f=fixture();await cancel(f);vi.stubEnv('STRIPE_SECRET_KEY','test');const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({id:'re',amount:5300,currency:'brl',payment_intent:'pi',status:'succeeded'})});vi.stubGlobal('fetch',fetch);await f.realProcess('cancel');await f.realProcess('cancel');expect(fetch).toHaveBeenCalledTimes(1);expect(fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe('porto-prime:cancel:cancel:0');expect(f.order.refundedTotal).toBe(53);expect(f.driver).toHaveLength(0);await confirmNoPickup(f);expect(f.driver[0].amount).toBe(8);});
 it('credita só a taxa retida e não repete estorno enquanto o Stripe estiver pendente',async()=>{const f=fixture();await cancel(f);vi.stubEnv('STRIPE_SECRET_KEY','test');const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({id:'re',amount:5300,currency:'brl',payment_intent:'pi',status:'pending'})});vi.stubGlobal('fetch',fetch);await f.realProcess('cancel');await f.realProcess('cancel');expect(fetch.mock.calls[1][1].method).toBe('GET');expect(f.driver).toHaveLength(0);await confirmNoPickup(f);expect(f.driver).toHaveLength(1);expect(f.driver[0].amount).toBe(8);expect(f.order.refundedTotal).toBe(0);expect(f.record.status).toBe('PENDING');});
 it('recusa resposta de reembolso incompatível sem marcar devolução como concluída',async()=>{const f=fixture();await cancel(f);vi.stubEnv('STRIPE_SECRET_KEY','test');vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({id:'re',amount:100,currency:'brl',payment_intent:'pi',status:'succeeded'})}));await expect(f.realProcess('cancel')).rejects.toThrow();expect(f.credits).toHaveLength(0);expect(f.order.refundedTotal).toBe(0);});
 it('Admin pode exigir devolução após cancelamento com aceite e sem coleta registrada',async()=>{const f=fixture();await cancel(f);f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});await f.service.reviewPickup('cancel','REQUIRED');expect(f.record.returnStatus).toBe('REQUIRED');expect(f.driver).toHaveLength(0);f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});await f.service.returnStep('cancel','IN_TRANSIT');await f.service.returnStep('cancel','ARRIVED');expect(f.driver).toHaveLength(0);f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});await f.service.returnStep('cancel','CONFIRMED');expect(f.driver[0].amount).toBe(8);expect(f.record.returnStatus).toBe('CONFIRMED');});
 it('não libera taxa como sem coleta se houver evento de retirada',async()=>{const f=fixture();await cancel(f);f.db.dispatchEvent.findFirst.mockResolvedValue({id:'pickup'});f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});await expect(f.service.reviewPickup('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow('registro de retirada');expect(f.driver).toHaveLength(0);expect(f.record.returnStatus).toBe('PENDING_VERIFICATION');});
 it('motoboy não pode aprovar ausência de retirada',async()=>{const f=fixture();await cancel(f);f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});await expect(f.service.reviewPickup('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow();expect(f.driver).toHaveLength(0);});

});

async function verifyHeldFeeWithAdmin(f:ReturnType<typeof fixture>){
 expect(f.record.returnStatus).toBe('PENDING_VERIFICATION');
 expect(f.driver).toHaveLength(0);
 f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});
 await f.service.returnStep('cancel','NO_PICKUP_CONFIRMED');
 f.auth.authenticate.mockResolvedValue({id:'u',role:'CUSTOMER'});
}
describe('Conferência de produtos e repasse',()=>{
 it('mantém os 50% indisponíveis após o reembolso até a conferência sem coleta',async()=>{
  const f=fixture(); f.order.total=0;f.order.storeCreditUsed=61;
  await cancel(f);await f.realProcess('cancel');
  expect(f.record).toMatchObject({status:'COMPLETED',returnStatus:'PENDING_VERIFICATION',fee:8});
  expect(f.driver).toHaveLength(0);
  expect(f.db.courierLedgerEntry.upsert).not.toHaveBeenCalled();
  await expect(f.service.returnStep('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow();
  await verifyHeldFeeWithAdmin(f);
  f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});
  await f.service.returnStep('cancel','NO_PICKUP_CONFIRMED');
  expect(f.record).toMatchObject({returnConfirmedBy:'admin',returnStatus:'NO_PICKUP_CONFIRMED'});
  expect(f.db.courierLedgerEntry.upsert).toHaveBeenCalledTimes(1);
  expect(f.driver[0].amount).toBe(8);
 });
 it('exigir devolução impede atalho sem retirada e preserva a taxa cotada',async()=>{
  const f=fixture();await cancel(f);
  f.auth.authenticate.mockResolvedValue({id:'admin',role:'ADMIN'});
  await f.service.returnStep('cancel','REQUIRED');
  await expect(f.service.returnStep('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow();
  await expect(f.service.returnStep('cancel','CONFIRMED')).rejects.toThrow();
  f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});
  await expect(f.service.returnStep('cancel','ARRIVED')).rejects.toThrow();
  await f.service.returnStep('cancel','IN_TRANSIT');
  await f.service.returnStep('cancel','ARRIVED');
  await expect(f.service.returnStep('cancel','CONFIRMED')).rejects.toThrow();
  expect(f.driver).toHaveLength(0);
  f.auth.authenticate.mockResolvedValue({id:'manager',role:'ADMIN'});
  await f.service.returnStep('cancel','CONFIRMED');
  expect(f.record.returnConfirmedBy).toBe('manager');
  expect(f.driver[0].amount).toBe(8);
  expect(f.driver).toHaveLength(1);
 });
 it('motoboy pode comunicar coleta não registrada, sem poder liberar a taxa',async()=>{
  const f=fixture();await cancel(f);
  f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});
  await f.service.returnStep('cancel','IN_TRANSIT');
  f.auth.authenticate.mockResolvedValue({id:'manager',role:'ADMIN'});
  await expect(f.service.returnStep('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow();
  expect(f.driver).toHaveLength(0);
 });
 it('evento de coleta impede confirmar sem retirada mesmo com etapa antiga e aceite ausente',async()=>{
  const f=fixture();
  f.db.deliveryOffer.findFirst.mockResolvedValue(null);
  f.db.dispatchEvent.findFirst.mockResolvedValue({id:'pickup',courierId:'c'});
  await cancel(f);
  expect(f.record).toMatchObject({returnStatus:'REQUIRED',fee:16});
  f.auth.authenticate.mockResolvedValue({id:'manager',role:'ADMIN'});
  await expect(f.service.returnStep('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow();
  expect(f.driver).toHaveLength(0);
 });
 it('reconfere evidências de coleta antes de aceitar sem retirada',async()=>{
  const f=fixture();await cancel(f);
  f.db.dispatchEvent.findFirst.mockResolvedValue({id:'pickup',courierId:'c'});
  f.auth.authenticate.mockResolvedValue({id:'manager',role:'ADMIN'});
  await expect(f.service.returnStep('cancel','NO_PICKUP_CONFIRMED')).rejects.toThrow();
  expect(f.driver).toHaveLength(0);
 });
 it('não repete crédito legado quando recebe os produtos',async()=>{
  const f=fixture();f.order.status='PICKED_UP';await cancel(f);
  f.driver.push({courierId:'c',amount:16});
  f.auth.authenticate.mockResolvedValue({id:'driver',role:'COURIER'});
  await f.service.returnStep('cancel','IN_TRANSIT');
  await f.service.returnStep('cancel','ARRIVED');
  f.auth.authenticate.mockResolvedValue({id:'manager',role:'ADMIN'});
  await f.service.returnStep('cancel','CONFIRMED');
  expect(f.driver).toHaveLength(1);
  expect(f.db.courierLedgerEntry.upsert).not.toHaveBeenCalled();
 });
 it('fila protegida, sem dados do cliente e com o número do pedido',async()=>{
  const f=fixture();
  await expect(f.service.pendingReturns()).rejects.toThrow();
  f.auth.authenticate.mockResolvedValue({id:'a',role:'ADMIN'});
  f.db.orderCancellation.findMany=vi.fn().mockResolvedValue([{id:'cancel',orderId:'o',returnStatus:'REQUIRED',
   order:{displayNumber:32,courier:{user:{name:'Diego'}},items:[{quantity:2,productName:'Produto'}],courierLedger:[]}}]);
  expect(await f.service.pendingReturns()).toEqual([{id:'cancel',orderId:'o',returnStatus:'REQUIRED',
   displayNumber:32,courier:'Diego',items:[{quantity:2,productName:'Produto'}],alreadyPaid:false}]);
 });
});
