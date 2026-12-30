// Drives the real app through roles and chats on a simulator, against the
// LOCAL Firebase emulators and a local backend only. See
// tests/firebase/README.md for how to run it (seed with seed-app-demo.js).
//
// Inside a wedding the app has tabs (lib/common/layout/wedding_shell.dart):
// Home, Schedule, RSVP, Chats (couple, wedding party and vendors) and More.
// More shows the person's role, Planning (People, Edit wedding) for the
// couple, and "Your weddings" to switch.
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';

import 'package:flutter_template/main.dart' as app;

Future<void> pumpUntil(WidgetTester tester, Finder finder, {int seconds = 20}) async {
  final end = DateTime.now().add(Duration(seconds: seconds));
  while (DateTime.now().isBefore(end)) {
    await tester.pump(const Duration(milliseconds: 200));
    if (finder.evaluate().isNotEmpty) return;
  }
  throw TestFailure('Timed out waiting for $finder');
}

// Waits out a page transition, so only one back button is on screen.
Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 10; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> tapAndSettle(WidgetTester tester, Finder finder) async {
  await pumpUntil(tester, finder);
  await settle(tester);
  await tester.tap(finder.first);
  await settle(tester);
}

Future<void> back(WidgetTester tester) async {
  await settle(tester);
  await tester.pageBack();
  await settle(tester);
}

final signIn = find.text('Invited to help, or in the wedding party? Sign in');
final accountMenu = find.byTooltip('Account');
final moreTab = find.byKey(const ValueKey('tab-more'));
final chatsTab = find.byKey(const ValueKey('tab-chats'));

// Logs out from wherever the app opened: the wedding list's account menu, or
// More inside a wedding.
Future<void> logOut(WidgetTester tester) async {
  if (moreTab.evaluate().isNotEmpty) {
    await tapAndSettle(tester, moreTab);
    await tapAndSettle(tester, find.text('Log out'));
  } else {
    await tapAndSettle(tester, accountMenu);
    await tapAndSettle(tester, find.text('Log out'));
  }
  await pumpUntil(tester, signIn);
}

// The simulator keeps the last session; start signed out.
Future<void> startSignedOut(WidgetTester tester) async {
  final end = DateTime.now().add(const Duration(seconds: 20));
  while (DateTime.now().isBefore(end) &&
      signIn.evaluate().isEmpty &&
      accountMenu.evaluate().isEmpty &&
      moreTab.evaluate().isEmpty) {
    await tester.pump(const Duration(milliseconds: 200));
  }
  if (signIn.evaluate().isEmpty) await logOut(tester);
}

Future<void> logIn(WidgetTester tester, String email) async {
  await tapAndSettle(tester, signIn);
  await pumpUntil(tester, find.widgetWithText(TextField, 'Email'));
  await tester.enterText(find.widgetWithText(TextField, 'Email'), email);
  await tester.enterText(find.widgetWithText(TextField, 'Password'), 'secret123');
  await tester.tap(find.widgetWithText(ElevatedButton, 'Log in'));
}

// From inside a wedding: More, then "Your weddings", then another wedding.
Future<void> switchTo(WidgetTester tester, String couple) async {
  await tapAndSettle(tester, moreTab);
  await tapAndSettle(tester, find.byKey(const ValueKey('more-exit')));
  await pumpUntil(tester, find.text('Your weddings'));
  await tapAndSettle(tester, find.text(couple));
  await pumpUntil(tester, moreTab);
}

Future<void> sendMessage(WidgetTester tester, String text) async {
  await pumpUntil(tester, find.widgetWithText(TextField, 'Message'));
  await tester.enterText(find.widgetWithText(TextField, 'Message'), text);
  await tester.tap(find.byTooltip('Send'));
  await pumpUntil(tester, find.text(text));
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('one account, three weddings, three roles; chats follow the role', (tester) async {
    // Never against the live project.
    expect(app.useFirebaseEmulators, isTrue, reason: 'run with --dart-define=USE_FIREBASE_EMULATORS=true');

    app.main();
    await startSignedOut(tester);
    final run = DateTime.now().millisecondsSinceEpoch % 100000;
    final mayaSays = 'Hello from Maya $run';
    final rioSays = 'Rio here, setlist soon $run';

    // Maya: wedding party at Priya & Arjun's, guest at Lena & Tom's, couple of her own.
    await logIn(tester, 'maya@example.test');
    await pumpUntil(tester, find.text('Your weddings'));
    await pumpUntil(tester, find.text('Priya & Arjun'));
    expect(find.text('Lena & Tom'), findsOneWidget);
    expect(find.text('Maya & Noor'), findsOneWidget);
    expect(find.text('Wedding party'), findsOneWidget);
    expect(find.text('Guest'), findsOneWidget);
    expect(find.text('Couple'), findsOneWidget);

    // Wedding party: the group chat, nothing to plan.
    await tapAndSettle(tester, find.text('Priya & Arjun'));
    await tapAndSettle(tester, moreTab);
    await pumpUntil(tester, find.text("You're in the wedding party"));
    expect(find.text('People'), findsNothing);
    expect(find.text('Edit wedding'), findsNothing);
    await tapAndSettle(tester, chatsTab);
    await pumpUntil(tester, find.text('Couple & wedding party'));
    expect(find.byIcon(Icons.storefront), findsNothing); // no vendor threads
    await tapAndSettle(tester, find.text('Couple & wedding party'));
    await sendMessage(tester, mayaSays);
    await back(tester);
    expect(chatsTab, findsOneWidget, reason: 'back stays inside the wedding, on its tabs');

    // Guest at another wedding: no Chats tab.
    await switchTo(tester, 'Lena & Tom');
    expect(chatsTab, findsNothing);
    await tapAndSettle(tester, moreTab);
    await pumpUntil(tester, find.text("You're a guest"));
    expect(find.text('People'), findsNothing);

    // Her own wedding: Planning, and inviting someone from People.
    await switchTo(tester, 'Maya & Noor');
    await tapAndSettle(tester, moreTab);
    await pumpUntil(tester, find.text("It's your wedding"));
    expect(find.text('Edit wedding'), findsOneWidget);
    await tapAndSettle(tester, find.text('People'));
    await pumpUntil(tester, find.text('Made this wedding'));
    await tapAndSettle(tester, find.text('Invite'));
    await pumpUntil(tester, find.text('Get code'));
    await tester.enterText(find.widgetWithText(TextField, 'Their name (for you)'), 'Noor');
    await tapAndSettle(tester, find.text('Get code'));
    await pumpUntil(tester, find.text('Invitation for Noor'));
    await tapAndSettle(tester, find.text('Done'));
    await pumpUntil(tester, find.text('Invited, not joined yet'));
    await back(tester);
    await pumpUntil(tester, find.text("It's your wedding"));

    // Log out; Rio the DJ logs in and lands in his only wedding.
    await logOut(tester);
    await logIn(tester, 'rio@example.test');
    await pumpUntil(tester, moreTab);
    await tapAndSettle(tester, moreTab);
    await pumpUntil(tester, find.text("You're a vendor"));
    await tapAndSettle(tester, chatsTab);
    // A vendor sees one thread, named for the couple; not the group chat.
    await pumpUntil(tester, find.text('Priya & Arjun'));
    expect(find.byIcon(Icons.storefront), findsOneWidget);
    expect(find.text('Couple & wedding party'), findsNothing);
    await tapAndSettle(tester, find.byIcon(Icons.storefront));
    await pumpUntil(tester, find.textContaining('Only the couple and this vendor'));
    expect(find.textContaining('Hello from Maya'), findsNothing);
    await sendMessage(tester, rioSays);
  });
}
