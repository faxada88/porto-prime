import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:porto_prime/core/theme/app_theme.dart';
import 'package:porto_prime/core/widgets/porto_conta_visitante.dart';
import 'package:porto_prime/core/widgets/prime_registration_widgets.dart';
import 'package:porto_prime/features/profile/presentation/pages/profile_page.dart';
import 'package:porto_prime/features/profile/presentation/pages/registration_page.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  Future<void> tap(WidgetTester t, Finder f) async {
    await t.ensureVisible(f);
    await t.pumpAndSettle();
    await t.tap(f);
    await t.pumpAndSettle();
  }

  for (final scale in [1.0, 2.0]) {
    testWidgets('Profile picker and application lookup at text scale $scale', (
      t,
    ) async {
      t.view.devicePixelRatio = 1;
      t.view.physicalSize = Size(scale > 1 ? 320 : 390, 800);
      addTearDown(t.view.reset);
      await t.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: TextScaler.linear(scale)),
            child: child!,
          ),
          home: const Scaffold(body: ProfilePage()),
        ),
      );
      t
          .widget<TropicalAccountWelcome>(find.byType(TropicalAccountWelcome))
          .onCreate();
      await t.pumpAndSettle();
      expect(find.byType(PrimeRegistrationRoleCard), findsNWidgets(3));
      for (final label in [
        'Cliente',
        'Motoboy',
        'Parceiro',
        'Acompanhar candidatura',
      ]) {
        expect(find.text(label), findsOneWidget);
      }
      await tap(t, find.text('Acompanhar candidatura'));
      expect(find.text('Consultar candidatura'), findsOneWidget);
      expect(find.text('CPF da candidatura'), findsOneWidget);
      t.view.viewInsets = const FakeViewPadding(bottom: 280);
      await t.pumpAndSettle();
      await t.ensureVisible(find.text('Consultar candidatura'));
      await t.pumpAndSettle();
      expect(t.takeException(), isNull);
      await t.pumpWidget(const SizedBox.shrink());
    });
  }
  for (final role in ['CUSTOMER', 'COURIER', 'PARTNER']) {
    testWidgets('Registration starts on the correct screen for $role', (
      t,
    ) async {
      SharedPreferences.setMockInitialValues({});
      t.view.devicePixelRatio = 1;
      t.view.physicalSize = const Size(360, 780);
      addTearDown(t.view.reset);
      await t.pumpWidget(
        MaterialApp(
          theme: AppTheme.light,
          home: RegistrationPage(role: role),
        ),
      );
      await t.pump(const Duration(milliseconds: 400));
      if (role == 'COURIER') {
        expect(find.text('Cadastro de motoboy'), findsOneWidget);
        expect(find.text('Marcar todos'), findsOneWidget);
        await tap(t, find.text('Marcar todos'));
        await t.scrollUntilVisible(
          find.text('Começar cadastro'),
          230,
          scrollable: find.byType(Scrollable).first,
        );
        await tap(t, find.text('Começar cadastro'));
        expect(find.text('Etapa 1 de 6'), findsOneWidget);
        expect(find.text('Dados pessoais'), findsOneWidget);
        expect(find.text('Continuar'), findsOneWidget);
      } else {
        expect(find.text('Etapa 1 de 3'), findsOneWidget);
        expect(find.text('Nome completo'), findsOneWidget);
        expect(find.text('Continuar'), findsOneWidget);
      }
      expect(t.takeException(), isNull);
      await t.pumpWidget(const SizedBox.shrink());
    });
  }
}
