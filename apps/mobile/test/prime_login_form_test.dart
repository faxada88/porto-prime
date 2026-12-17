import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/core/widgets/prime_login_form.dart';

void main() {
  for (final scale in [1.0, 2.0]) {
    testWidgets(
      'Login keeps actions and credentials when the keyboard opens at $scale',
      (tester) async {
        tester.view.devicePixelRatio = 1;
        tester.view.physicalSize = const Size(340, 760);
        addTearDown(tester.view.reset);
        final email = TextEditingController(),
            password = TextEditingController();
        final actions = <String>[];
        addTearDown(email.dispose);
        addTearDown(password.dispose);
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.light,
            builder: (ctx, child) => MediaQuery(
              data: MediaQuery.of(ctx).copyWith(
                disableAnimations: true,
                textScaler: TextScaler.linear(scale),
              ),
              child: child!,
            ),
            home: Scaffold(
              resizeToAvoidBottomInset: false,
              body: Align(
                alignment: Alignment.bottomCenter,
                child: PrimeLoginForm(
                  email: email,
                  password: password,
                  busy: false,
                  onClose: () => actions.add('close'),
                  onRecover: () => actions.add('recover'),
                  onCreate: () => actions.add('create'),
                  onSupport: () => actions.add('support'),
                  onSubmit: () async {
                    actions.add('submit');
                  },
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final fields = find.byType(TextField);
        expect(fields, findsNWidgets(2));
        await tester.enterText(fields.first, 'teste@example.com');
        tester.view.viewInsets = const FakeViewPadding(bottom: 280);
        await tester.pumpAndSettle();
        await tester.enterText(fields.last, 'example');
        expect(tester.widget<TextField>(fields.last).obscureText, isTrue);
        Future<void> tap(Finder finder) async {
          await tester.ensureVisible(finder);
          await tester.pumpAndSettle();
          await tester.tap(finder);
          await tester.pumpAndSettle();
        }

        await tap(find.byTooltip('Mostrar senha'));
        expect(tester.widget<TextField>(fields.last).obscureText, isFalse);
        expect(email.text, 'teste@example.com');
        expect(password.text, 'example');
        await tap(find.text('Entrar na Porto Prime'));
        tester.view.resetViewInsets();
        await tester.pumpAndSettle();
        await tap(find.text('Esqueci minha senha'));
        await tap(find.text('Criar conta'));
        await tap(find.text('Preciso de ajuda para entrar'));
        await tap(find.byTooltip('Fechar entrada'));
        expect(actions, ['submit', 'recover', 'create', 'support', 'close']);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
