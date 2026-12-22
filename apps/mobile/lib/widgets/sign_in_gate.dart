// patch-sign-in-gate: one sign-in page everywhere in the app. A screen that needs an account is wrapped in SignInGate (in app.dart):
// signed out, it shows the My orders design (the moving LEAP logo, one line saying what signing in shows, Log in, and
// "New here? Create an account"); signed in, the real screen, built fresh, so it loads the buyer's data at once.
// A screen never opens empty for a signed-out visitor any more.
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../core/app_strings.dart';
import '../core/auth_state.dart';
import '../core/language_state.dart';
import '../core/theme.dart';
import 'logo_flight.dart';

class SignInGate extends StatelessWidget {
  const SignInGate({
    super.key,
    required this.titleEn,
    required this.titleAr,
    required this.lineEn,
    required this.lineAr,
    required this.child,
  });

  final String titleEn;
  final String titleAr;
  final String lineEn;
  final String lineAr;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthState>();
    if (auth.isLoggedIn) return child;
    final isAr = context.watch<LanguageState>().isArabic;
    final title = Text(isAr ? titleAr : titleEn);
    if (auth.isLoading) {
      // the saved sign-in is still being read when the app opens: wait, do not show the sign-in page for a moment
      return Scaffold(appBar: AppBar(title: title), body: const Center(child: CircularProgressIndicator()));
    }
    return Scaffold(
      key: const Key('sign-in-gate'),
      appBar: AppBar(title: title),
      body: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(28, 24, 28, 60),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Center(child: FlyingLogo(size: 112, home: true)),
              const SizedBox(height: 22),
              Text(
                isAr ? lineAr : lineEn,
                textAlign: TextAlign.center,
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
              ),
              const SizedBox(height: 20),
              ElevatedButton(key: const Key('sign-in-gate-log-in'), onPressed: () => LogoFlight.open(context, '/login'), child: Text(tr(context, 'log_in'))),
              const SizedBox(height: 6),
              TextButton(
                key: const Key('sign-in-gate-sign-up'),
                onPressed: () => LogoFlight.open(context, '/signup'),
                child: Text(
                  isAr ? 'جديد هنا؟ أنشئ حساباً' : 'New here? Create an account',
                  style: TextStyle(fontWeight: FontWeight.w700, color: LeapPalette.of(context).signal),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
