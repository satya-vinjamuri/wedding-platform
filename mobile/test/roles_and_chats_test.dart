// Roles per wedding, the wedding switcher and chats: the parts that don't
// need Firebase. Access rules themselves are tested against the emulator in
// tests/firebase.
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_template/models/wedding_role.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';
import 'package:flutter_template/services/auth_service.dart';
import 'package:flutter_template/services/wedding_data_service.dart';
import 'package:flutter_template/screens/account/wedding_switcher_screen.dart';
import 'package:flutter_template/screens/chats/chat_list_screen.dart' show shortTime;
import 'package:flutter_template/services/chat_service.dart';
import 'package:flutter_template/services/members_service.dart';

// Stands in for Firestore: weddings by id.
class _FakeWeddings implements WeddingDataService {
  _FakeWeddings(this.byId);
  final Map<String, WeddingConfig> byId;
  @override
  Future<WeddingConfig?> fetchByOwnerUid(String uid) async => byId[uid];
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeAuth implements AuthService {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  group('WeddingRole', () {
    test('matches backend/lib/roles.js and firestore.rules', () {
      expect(WeddingRole.values.map((r) => r.wire), ['couple', 'wedding_party', 'guest', 'vendor']);
      expect(WeddingRole.values.where((r) => r.canManagePeople), [WeddingRole.couple]);
      expect(WeddingRole.values.where((r) => r.canUsePartyChat), [WeddingRole.couple, WeddingRole.weddingParty]);
      expect(WeddingRole.values.where((r) => r.hasVendorThread), [WeddingRole.vendor]);
      expect(WeddingRole.guest.hasChats, isFalse);
      expect(ChatIds.vendor('abc'), 'vendor_abc');
    });

    test('unknown roles from a newer backend are skipped, not crashed on', () {
      expect(WeddingRole.fromWire('officiant'), isNull);
      expect(WeddingMembership.fromJson({'weddingId': 'w', 'role': 'officiant'}), isNull);
    });
  });

  group('creators/admins (the couple role) edit the wedding', () {
    test('only the couple can edit, matching backend/lib/roles.js and firestore.rules', () {
      expect(WeddingRole.values.where((r) => r.canEditWedding), [WeddingRole.couple]);
    });

    WeddingConfigProvider provider() => WeddingConfigProvider(
          service: _FakeWeddings({'owner-uid': WeddingConfig.blank().copyWith(brideName: 'Priya')}),
          authService: _FakeAuth(),
        );

    test('a creator opens the builder on the shared wedding, not their own', () async {
      final p = provider();
      await p.loadForMember('owner-uid', isOwner: false, canEdit: true);
      expect(p.isLoaded, isTrue);
      expect(p.config!.brideName, 'Priya');
      expect(p.ownerUid, 'owner-uid'); // the builder saves and uploads here
      expect(p.isOwnerMode, isTrue);
    });

    test('wedding party, guests and vendors only view it', () async {
      final p = provider();
      await p.loadForMember('owner-uid', isOwner: false);
      expect(p.isLoaded, isTrue);
      expect(p.ownerUid, isNull);
      expect(p.isOwnerMode, isFalse);
    });

    test("a creator never gets a blank wedding when the couple's is gone", () async {
      final p = provider();
      await p.loadForMember('deleted-wedding', isOwner: false, canEdit: true);
      expect(p.notFound, isTrue);
    });

    test('the account that made it can start from blank', () async {
      final p = provider();
      await p.loadForMember('new-owner', isOwner: true);
      expect(p.isLoaded, isTrue);
      expect(p.ownerUid, 'new-owner');
    });
  });

  group('WeddingMembership', () {
    test('one person, different roles in different weddings', () {
      final list = [
        {'weddingId': 'me', 'role': 'couple', 'isOwner': true, 'coupleName': 'Sam & Alex', 'displayName': 'Sam'},
        {'weddingId': 'a', 'role': 'wedding_party', 'coupleName': 'Priya & Arjun', 'weddingDate': '2027-05-01'},
        {'weddingId': 'b', 'role': 'guest', 'appName': 'Lena and Tom'},
      ].map(WeddingMembership.fromJson).toList();
      expect(list.map((m) => m!.role), [WeddingRole.couple, WeddingRole.weddingParty, WeddingRole.guest]);
      expect(list[0]!.isOwner, isTrue);
      expect(list[0]!.displayName, 'Sam');
      expect(list[1]!.date, DateTime(2027, 5, 1));
      expect(list[2]!.title, 'Lena and Tom');
      expect(WeddingMembership.newOwnWedding('u1').title, 'Your wedding');
    });
  });

  group('chats', () {
    test('the couple see the vendor; the vendor sees the couple', () {
      final chat = ChatSummary.fromMap('vendor_dj', {'vendorName': 'Rio', 'vendorCategory': 'DJ'});
      expect(chat.isParty, isFalse);
      expect(chat.titleFor(WeddingRole.couple, 'Priya & Arjun'), 'Rio · DJ');
      expect(chat.titleFor(WeddingRole.vendor, 'Priya & Arjun'), 'Priya & Arjun');
      expect(ChatSummary.fromMap('party', const {}).titleFor(WeddingRole.weddingParty, ''), 'Couple & wedding party');
    });

    test('party first, then active threads by latest message', () {
      final chats = [
        ChatSummary(id: 'vendor_a', isParty: false, vendorName: 'A', lastMessageAt: DateTime(2027, 1, 1)),
        const ChatSummary(id: 'vendor_old', isParty: false, vendorName: 'Old', active: false),
        ChatSummary(id: 'vendor_b', isParty: false, vendorName: 'B', lastMessageAt: DateTime(2027, 2, 1)),
        const ChatSummary(id: 'party', isParty: true),
      ]..sort(ChatSummary.compare);
      expect(chats.map((c) => c.id), ['party', 'vendor_b', 'vendor_a', 'vendor_old']);
    });

    test('times read naturally', () {
      final now = DateTime(2027, 3, 10, 18); // a Wednesday
      expect(shortTime(DateTime(2027, 3, 10, 9, 5), now: now), '09:05');
      expect(shortTime(DateTime(2027, 3, 8, 9), now: now), 'Mon');
      expect(shortTime(DateTime(2027, 1, 2), now: now), 'Jan 2');
    });
  });

  group('MembersService', () {
    test('sends the sign-in token and reads weddings', () async {
      late http.Request seen;
      final service = MembersService(
        idToken: () async => 'tok',
        client: MockClient((req) async {
          seen = req;
          return http.Response(jsonEncode({
            'hasOwnWedding': false,
            'weddings': [
              {'weddingId': 'a', 'role': 'vendor', 'coupleName': 'Priya & Arjun'},
              {'weddingId': 'b', 'role': 'not-a-role'},
            ],
          }), 200);
        }),
      );
      final result = await service.myWeddings();
      expect(seen.url.path, '/api/members/me');
      expect(seen.headers['Authorization'], 'Bearer tok');
      expect(result.weddings.single.role, WeddingRole.vendor);
      expect(result.hasOwnWedding, isFalse);
    });

    test('shows the backend\'s message on failure', () async {
      final service = MembersService(
        idToken: () async => 'tok',
        client: MockClient((_) async => http.Response(jsonEncode({'error': 'That invitation has expired.'}), 410)),
      );
      expect(
        () => service.join('ABCD-EFGH'),
        throwsA(isA<MembersException>().having((e) => e.message, 'message', 'That invitation has expired.')),
      );
    });

    test('signed out: asks to sign in, sends nothing', () async {
      var called = false;
      final service = MembersService(
        idToken: () async => null,
        client: MockClient((_) async {
          called = true;
          return http.Response('{}', 200);
        }),
      );
      await expectLater(service.myWeddings(), throwsA(isA<MembersException>()));
      expect(called, isFalse);
    });

    test('invitation codes are shown in two halves', () {
      const invite = WeddingInvite(code: 'ABCDEFGH', role: WeddingRole.weddingParty, name: 'Maya');
      expect(invite.displayCode, 'ABCD-EFGH');
      expect(invite.shareMessage('Priya & Arjun'), contains('as wedding party'));
      expect(invite.shareMessage('Priya & Arjun'), contains('ABCD-EFGH'));
    });
  });

  group('WeddingSwitcherList', () {
    testWidgets('lists each wedding with the role there, and opens one', (tester) async {
      WeddingMembership? opened;
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: WeddingSwitcherList(
            weddings: const [
              WeddingMembership(weddingId: 'c', role: WeddingRole.couple, isOwner: true, coupleName: 'Sam & Alex'),
              WeddingMembership(weddingId: 'a', role: WeddingRole.weddingParty, isOwner: false, coupleName: 'Priya & Arjun'),
              WeddingMembership(weddingId: 'b', role: WeddingRole.guest, isOwner: false, coupleName: 'Lena & Tom'),
            ],
            onOpen: (w) => opened = w,
            onStartOwn: () {},
            onJoin: () {},
          ),
        ),
      ));
      expect(find.text('Couple'), findsOneWidget);
      expect(find.text('Wedding party'), findsOneWidget);
      expect(find.text('Guest'), findsOneWidget);
      expect(find.text('Plan our own wedding'), findsNothing);

      await tester.tap(find.text('Priya & Arjun'));
      expect(opened?.weddingId, 'a');
    });

    testWidgets('no weddings yet: join, or start your own', (tester) async {
      var joined = false;
      await tester.pumpWidget(MaterialApp(
        home: Scaffold(
          body: WeddingSwitcherList(
            weddings: const [],
            showStartOwn: true,
            onOpen: (_) {},
            onStartOwn: () {},
            onJoin: () => joined = true,
          ),
        ),
      ));
      expect(find.textContaining("not in any weddings yet"), findsOneWidget);
      expect(find.text('Plan our own wedding'), findsOneWidget);
      await tester.tap(find.text('Join a wedding'));
      expect(joined, isTrue);
    });
  });
}
