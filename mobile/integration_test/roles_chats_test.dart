// Drives the real app through roles and chats on a simulator, against the
// LOCAL Firebase emulators and a local backend only. See
// tests/firebase/README.md for how to run it.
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

// The simulator keeps the last session; start signed out.
Future<void> startSignedOut(WidgetTester tester) async {
  final home = find.text('Log In');
  final account = find.byTooltip('Account');
  final end = DateTime.now().add(const Duration(seconds: 20));
  while (DateTime.now().isBefore(end) && home.evaluate().isEmpty && account.evaluate().isEmpty) {
    await tester.pump(const Duration(milliseconds: 200));
  }
  if (account.evaluate().isNotEmpty) {
    await settle(tester);
    await tester.tap(account.first);
    await pumpUntil(tester, find.text('Log out'));
    await settle(tester);
    await tester.tap(find.text('Log out'));
  }
}

Future<void> logIn(WidgetTester tester, String email) async {
  await pumpUntil(tester, find.text('Log In'));
  await settle(tester);
  await tester.tap(find.text('Log In'));
  await pumpUntil(tester, find.widgetWithText(TextField, 'Email'));
  await tester.enterText(find.widgetWithText(TextField, 'Email'), email);
  await tester.enterText(find.widgetWithText(TextField, 'Password'), 'secret123');
  await tester.tap(find.widgetWithText(ElevatedButton, 'Log in'));
}

// Waits out the page transition, so only one back button is on screen.
Future<void> settle(WidgetTester tester) async {
  for (var i = 0; i < 10; i++) {
    await tester.pump(const Duration(milliseconds: 100));
  }
}

Future<void> back(WidgetTester tester) async {
  await settle(tester);
  await tester.pageBack();
  await settle(tester);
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

    // Wedding party: the group chat, nothing to manage.
    await tester.tap(find.text('Priya & Arjun'));
    await pumpUntil(tester, find.text("You're in the wedding party"));
    await pumpUntil(tester, find.text('Chats'));
    expect(find.text('People'), findsNothing);
    expect(find.text('Edit wedding'), findsNothing);
    await tester.tap(find.text('Chats'));
    await pumpUntil(tester, find.text('Couple & wedding party'));
    expect(find.byIcon(Icons.storefront), findsNothing); // no vendor threads
    await tester.tap(find.text('Couple & wedding party'));
    await sendMessage(tester, mayaSays);
    await back(tester);
    await back(tester);

    // Guest at another wedding: no chats.
    await tester.tap(find.byTooltip('Switch wedding'));
    await pumpUntil(tester, find.text('Lena & Tom'));
    await tester.tap(find.text('Lena & Tom'));
    await pumpUntil(tester, find.text("You're a guest"));
    await pumpUntil(tester, find.text('The wedding'));
    expect(find.text('Chats'), findsNothing);

    // Her own wedding: people, editing, and inviting someone.
    await tester.tap(find.byTooltip('Switch wedding'));
    await pumpUntil(tester, find.text('Maya & Noor'));
    await tester.tap(find.text('Maya & Noor'));
    await pumpUntil(tester, find.text("It's your wedding"));
    await pumpUntil(tester, find.text('Edit wedding'));
    await tester.tap(find.text('People'));
    await pumpUntil(tester, find.text('Made this wedding'));
    await tester.tap(find.text('Invite'));
    await pumpUntil(tester, find.text('Get code'));
    await tester.enterText(find.widgetWithText(TextField, 'Their name (for you)'), 'Noor');
    await tester.tap(find.text('Get code'));
    await pumpUntil(tester, find.text('Invitation for Noor'));
    await tester.tap(find.text('Done'));
    await pumpUntil(tester, find.text('Invited, not joined yet'));
    await back(tester);

    // Log out; Rio the DJ logs in and lands in his only wedding.
    await settle(tester);
    await tester.tap(find.byTooltip('Account'));
    await pumpUntil(tester, find.text('Log out'));
    await settle(tester);
    await tester.tap(find.text('Log out'));
    await logIn(tester, 'rio@example.test');
    await pumpUntil(tester, find.text("You're a vendor"));
    await settle(tester);
    await tester.tap(find.text('Chats'));
    // A vendor sees one thread, named for the couple; not the group chat.
    await pumpUntil(tester, find.text('Priya & Arjun'));
    expect(find.byIcon(Icons.storefront), findsOneWidget);
    expect(find.text('Couple & wedding party'), findsNothing);
    await settle(tester);
    await tester.tap(find.byIcon(Icons.storefront));
    await pumpUntil(tester, find.textContaining('Only the couple and this vendor'));
    expect(find.textContaining('Hello from Maya'), findsNothing);
    await sendMessage(tester, rioSays);
  });
}
