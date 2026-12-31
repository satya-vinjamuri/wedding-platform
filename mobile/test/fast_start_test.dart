// The app opens without waiting for the network: the saved wedding list and
// the phone's copy of the wedding show first, and the backend is woken at
// launch. Sign-in, Firestore and the backend are fakes.
import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:flutter_template/models/wedding_config.dart';
import 'package:flutter_template/models/wedding_role.dart';
import 'package:flutter_template/providers/account_provider.dart';
import 'package:flutter_template/providers/wedding_config_provider.dart';
import 'package:flutter_template/services/auth_service.dart';
import 'package:flutter_template/services/members_service.dart';
import 'package:flutter_template/services/wedding_data_service.dart';

class _User implements User {
  _User(this.uid);
  @override
  final String uid;
  @override
  bool get emailVerified => true;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Auth implements AuthService {
  _Auth(this.currentUser);
  @override
  User? currentUser;
  @override
  Future<void> signOut() async => currentUser = null;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

// The backend answers only when the test says so.
class _SlowMembers implements MembersService {
  var answer = Completer<({List<WeddingMembership> weddings, bool hasOwnWedding})>();
  int calls = 0;
  @override
  Future<({List<WeddingMembership> weddings, bool hasOwnWedding})> myWeddings() {
    calls++;
    return answer.future;
  }
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Weddings implements WeddingDataService {
  final saved = <String, WeddingConfig>{};
  final server = <String, Completer<WeddingConfig?>>{};
  @override
  Future<WeddingConfig?> cachedByOwnerUid(String uid) async => saved[uid];
  @override
  Future<WeddingConfig?> fetchByOwnerUid(String uid) => (server[uid] ??= Completer()).future;
  @override
  void clearCache() {}
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

WeddingMembership m(String id, WeddingRole role) => WeddingMembership(weddingId: id, role: role, isOwner: false, coupleName: id);
WeddingConfig named(String bride) => WeddingConfig.blank().copyWith(brideName: bride);

void main() {
  group('opening with a saved wedding list', () {
    late _SlowMembers members;
    setUp(() => members = _SlowMembers());

    test('first start on this phone waits for the backend, then saves the list', () async {
      SharedPreferences.setMockInitialValues({});
      final account = AccountProvider(auth: _Auth(_User('maya')), members: members);
      var done = false;
      final init = account.init().then((_) => done = true);
      await pumpEventQueue();
      expect(done, isFalse, reason: 'nothing saved yet: wait');
      members.answer.complete((weddings: [m('priya', WeddingRole.weddingParty)], hasOwnWedding: false));
      await init;
      expect(account.selected?.weddingId, 'priya');
      expect((await SharedPreferences.getInstance()).getString('weddings_list_maya'), contains('priya'));
    });

    test('next start opens at once from the saved list and the wedding open last time', () async {
      SharedPreferences.setMockInitialValues({'selected_wedding_id': 'lena'});
      final first = AccountProvider(auth: _Auth(_User('maya')), members: members);
      final init1 = first.init();
      members.answer.complete((weddings: [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.guest)], hasOwnWedding: false));
      await init1;
      await pumpEventQueue();

      members.answer = Completer(); // the backend is asleep this time
      final account = AccountProvider(auth: _Auth(_User('maya')), members: members);
      await account.init(); // returns without the backend
      expect(account.initialized, isTrue);
      expect(account.weddings.map((w) => w.weddingId), ['priya', 'lena']);
      expect(account.selected?.weddingId, 'lena');
      expect(account.loading, isTrue, reason: 'still bringing the list up to date');

      // The backend wakes: a role changed.
      members.answer.complete((weddings: [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.weddingParty)], hasOwnWedding: false));
      await pumpEventQueue();
      expect(account.selected?.role, WeddingRole.weddingParty);
      expect(account.loading, isFalse);
    });

    test("one account's saved list never shows for another, and signing out forgets it", () async {
      SharedPreferences.setMockInitialValues({
        'weddings_list_maya': '{"weddings":[{"weddingId":"priya","role":"wedding_party"}],"hasOwnWedding":false}',
      });
      final auth = _Auth(_User('rio'));
      final rio = AccountProvider(auth: auth, members: members);
      final init = rio.init();
      await pumpEventQueue();
      expect(rio.initialized, isFalse, reason: "Rio has no saved list: waits for the backend");
      members.answer.complete((weddings: <WeddingMembership>[], hasOwnWedding: false));
      await init;

      final mayaAuth = _Auth(_User('maya'));
      members.answer = Completer();
      final maya = AccountProvider(auth: mayaAuth, members: members);
      await maya.init();
      expect(maya.weddings.single.weddingId, 'priya');
      await maya.signOut();
      expect((await SharedPreferences.getInstance()).getString('weddings_list_maya'), isNull);
      // The background refresh finishing after sign-out changes nothing.
      members.answer.complete((weddings: [m('priya', WeddingRole.weddingParty)], hasOwnWedding: false));
      await pumpEventQueue();
      expect(maya.weddings, isEmpty);
      expect(maya.loading, isFalse);
    });

    test('a damaged saved list is ignored', () async {
      SharedPreferences.setMockInitialValues({'weddings_list_maya': 'not json'});
      final account = AccountProvider(auth: _Auth(_User('maya')), members: members);
      final init = account.init();
      members.answer.complete((weddings: [m('lena', WeddingRole.guest)], hasOwnWedding: false));
      await init;
      expect(account.weddings.single.weddingId, 'lena');
    });
  });

  group("opening a wedding from the phone's saved copy", () {
    late _Weddings data;
    late WeddingConfigProvider provider;
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      data = _Weddings();
      provider = WeddingConfigProvider(service: data, authService: _Auth(null));
    });

    test('the saved copy shows at once, then the up-to-date one replaces it', () async {
      data.saved['w1'] = named('Old Ann');
      final load = provider.loadForMember('w1', isOwner: false);
      await pumpEventQueue();
      expect(provider.isLoaded, isTrue);
      expect(provider.config?.brideName, 'Old Ann');
      data.server['w1']!.complete(named('Ann'));
      await load;
      expect(provider.config?.brideName, 'Ann');
    });

    test('offline with a saved copy: keeps showing it, no error', () async {
      data.saved['w1'] = named('Ann');
      final load = provider.loadForMember('w1', isOwner: false);
      await pumpEventQueue();
      data.server['w1']!.completeError(const WeddingDataException('offline'));
      await load;
      expect([provider.isLoaded, provider.config?.brideName, provider.errorMessage], [true, 'Ann', null]);
    });

    test('no saved copy: waits, and shows the error when offline', () async {
      final load = provider.loadForMember('w1', isOwner: false);
      await pumpEventQueue();
      expect(provider.isLoaded, isFalse);
      data.server['w1']!.completeError(const WeddingDataException('offline'));
      await load;
      expect(provider.errorMessage, 'offline');
    });

    test('a slow answer for a wedding already left does not replace the new one', () async {
      final first = provider.loadForMember('w1', isOwner: false);
      await pumpEventQueue();
      provider.unloadMemberWedding();
      final second = provider.loadForMember('w2', isOwner: false);
      data.server['w2'] = Completer()..complete(named('Second'));
      await second;
      data.server['w1']!.complete(named('First'));
      await first;
      expect([provider.weddingId, provider.config?.brideName], ['w2', 'Second']);
    });
  });

  test('the backend is woken at launch, and a failure is ignored', () async {
    final asked = <Uri>[];
    wakeBackend(client: MockClient((req) async {
      asked.add(req.url);
      return http.Response('{}', 200);
    }));
    await pumpEventQueue();
    expect(asked.single.path, '/api/codes/rules');
    wakeBackend(client: MockClient((_) async => throw http.ClientException('offline')));
    await pumpEventQueue();
  });
}
