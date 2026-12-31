// Drives the real app on a simulator through a test wedding: as a guest
// (find it by code, the tabs, RSVP, back) and signed in as its couple
// (their wedding, back to their weddings, looking up a wedding by code).
//
// Touches only the wedding and account named on the command line:
//   flutter drive --driver=test_driver/integration_test.dart \
//     --target=integration_test/navigation_live_test.dart \
//     --dart-define=TEST_WEDDING_CODE=... --dart-define=TEST_GUEST_NAME=... \
//     --dart-define=TEST_EMAIL=... --dart-define=TEST_PASSWORD=... \
//     --dart-define=BACKEND_URL=http://localhost:4000
// It sends an RSVP for TEST_GUEST_NAME.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'package:flutter_template/main.dart' as app;

const _code = String.fromEnvironment('TEST_WEDDING_CODE');
const _guest = String.fromEnvironment('TEST_GUEST_NAME');
const _email = String.fromEnvironment('TEST_EMAIL');
const _password = String.fromEnvironment('TEST_PASSWORD');

Finder _key(String k) => find.byKey(ValueKey(k));

Future<void> pumpUntil(WidgetTester tester, Finder finder, {int seconds = 30}) async {
  final end = DateTime.now().add(Duration(seconds: seconds));
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 200));
    if (finder.evaluate().isNotEmpty) return;
  }
  throw TestFailure('Timed out waiting for $finder');
}

Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 8; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> tap(WidgetTester tester, Finder finder) async {
  await pumpUntil(tester, finder);
  await settle(tester);
  await tester.ensureVisible(finder.first);
  await settle(tester);
  await tester.tap(finder.first);
  await settle(tester);
}

void main() {
  final binding = IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  Future<void> shot(WidgetTester tester, String name) async {
    await settle(tester);
    await binding.takeScreenshot(name);
  }

  testWidgets('moving around a wedding, as a guest and as its couple', (tester) async {
    expect(_code.isNotEmpty && _guest.isNotEmpty && _email.isNotEmpty && _password.isNotEmpty, isTrue,
        reason: 'pass the test wedding and account with --dart-define');

    app.main();

    // The simulator keeps the last session: start from the start screen.
    final start = find.text("I'm a guest");
    final end = DateTime.now().add(const Duration(seconds: 30));
    while (DateTime.now().isBefore(end) && start.evaluate().isEmpty) {
      await tester.pump(const Duration(milliseconds: 300));
      if (_key('tab-more').evaluate().isNotEmpty) {
        await tap(tester, _key('tab-more'));
        final logOut = find.text('Log out');
        await tap(tester, logOut.evaluate().isNotEmpty ? logOut : _key('more-exit'));
      } else if (find.byTooltip('Account').evaluate().isNotEmpty) {
        await tap(tester, find.byTooltip('Account'));
        await tap(tester, find.text('Log out'));
      }
    }

    // ── A guest, no account ────────────────────────────────────────────────
    await tap(tester, start);
    await tester.enterText(find.widgetWithText(TextField, 'Wedding code'), _code);
    await tap(tester, find.text('Find wedding'));
    await pumpUntil(tester, _key('tab-home'));
    await settle(tester);
    expect(find.text('Find your wedding'), findsNothing, reason: 'the search closes once the wedding opens');
    await shot(tester, '1-guest-home');

    await tap(tester, _key('tab-RSVP'));
    await pumpUntil(tester, find.text('Find your invitation'));
    expect(_key('tab-home'), findsOneWidget);
    await shot(tester, '2-rsvp');

    await tester.enterText(_key('rsvp-name'), _guest);
    await tap(tester, _key('rsvp-find'));
    await pumpUntil(tester, _key('rsvp-submit'));
    await shot(tester, '3-invitation');
    final yes = find.byWidgetPredicate((w) => w is ChoiceChip && (w.key as ValueKey?)?.value.toString().endsWith('-yes') == true);
    await tap(tester, yes);
    await tap(tester, _key('rsvp-submit'));
    await pumpUntil(tester, _key('rsvp-done'));
    await shot(tester, '4-rsvp-sent');

    // Home, and Home's RSVP button goes to the same RSVP tab.
    await tap(tester, _key('tab-home'));
    await pumpUntil(tester, find.text("WE'RE GETTING MARRIED"));
    await tap(tester, _key('home-rsvp'));
    await pumpUntil(tester, _key('rsvp-done'));

    // A page from More, and back.
    await tap(tester, _key('tab-more'));
    await tap(tester, _key('more-Our story'));
    await pumpUntil(tester, find.byType(BackButton));
    expect(_key('tab-home'), findsOneWidget, reason: 'tabs stay on deeper pages');
    await shot(tester, '5-story-from-more');
    await tap(tester, find.byType(BackButton));
    await pumpUntil(tester, _key('more-exit'));
    expect(find.byType(BackButton), findsNothing);

    await tap(tester, _key('more-exit'));
    await pumpUntil(tester, start);

    // ── Signed in as the couple ────────────────────────────────────────────
    await tap(tester, find.text("We're the couple"));
    final toLogIn = find.text('Already have an account? Log in');
    await pumpUntil(tester, find.widgetWithText(TextField, 'Email'));
    if (toLogIn.evaluate().isNotEmpty) await tap(tester, toLogIn);
    await tester.enterText(find.widgetWithText(TextField, 'Email'), _email);
    await tester.enterText(find.widgetWithText(TextField, 'Password'), _password);
    await tap(tester, find.widgetWithText(ElevatedButton, 'Log in'));

    // Their one wedding opens straight away, in tabs.
    await pumpUntil(tester, _key('home-exit'), seconds: 45);
    await shot(tester, '6-couple-home');
    await tap(tester, _key('tab-more'));
    await pumpUntil(tester, find.text('Edit wedding'));
    expect(find.text('People'), findsOneWidget);
    await shot(tester, '7-couple-more');

    // Back to their weddings, and look up a wedding by its code.
    await tap(tester, _key('tab-home'));
    await tap(tester, _key('home-exit'));
    await pumpUntil(tester, _key('switcher-find'));
    await shot(tester, '8-your-weddings');
    await tap(tester, _key('switcher-find'));
    await tester.enterText(find.widgetWithText(TextField, 'Wedding code'), _code);
    await tap(tester, find.text('Find wedding'));
    await pumpUntil(tester, _key('home-exit'));
    await settle(tester);
    expect(find.text('Find your wedding'), findsNothing);
    await tap(tester, _key('tab-more'));
    await pumpUntil(tester, _key('more-exit'));
    // Opened by code it's the guest view: no planning tools.
    expect(find.text('Edit wedding'), findsNothing);
    expect(find.text('People'), findsNothing);
    await shot(tester, '9-viewing-by-code');

    await tap(tester, _key('more-exit'));
    await pumpUntil(tester, _key('switcher-find'));

    // Their own wedding again, with its planning tools.
    await tap(tester, find.textContaining('TEST Avery'));
    await pumpUntil(tester, _key('home-exit'));
    await tap(tester, _key('tab-more'));
    await pumpUntil(tester, find.text('Edit wedding'));

    await tap(tester, find.text('Log out'));
    await pumpUntil(tester, start);
  });
}
