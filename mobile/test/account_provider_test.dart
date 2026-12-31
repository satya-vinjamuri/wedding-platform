// The signed-in person and their weddings (lib/providers/account_provider.dart),
// with sign-in and the backend replaced by fakes.
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:flutter_template/models/wedding_role.dart';
import 'package:flutter_template/providers/account_provider.dart';
import 'package:flutter_template/services/auth_service.dart';
import 'package:flutter_template/services/members_service.dart';

class _FakeUser implements User {
  _FakeUser(this.uid, {this.emailVerified = true});
  @override
  final String uid;
  @override
  final bool emailVerified;
  @override
  String? get email => '$uid@example.com';
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeAuth implements AuthService {
  User? user;
  final calls = <String>[];
  @override
  User? get currentUser => user;
  @override
  Future<User> login(String email, String password) async => user = _FakeUser(email.split('@').first);
  @override
  Future<void> signOut() async {
    calls.add('signOut');
    user = null;
  }
  @override
  Future<void> reauthenticate(String password) async {
    calls.add('reauthenticate');
    if (password != 'right') throw AuthException('Wrong password.');
  }
  @override
  Future<void> deleteAccount(String password) async => calls.add('deleteAccount');
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeMembers implements MembersService {
  List<WeddingMembership> weddings = [];
  bool hasOwn = false;
  Object? failWith;
  final calls = <String>[];
  @override
  Future<({List<WeddingMembership> weddings, bool hasOwnWedding})> myWeddings() async {
    if (failWith != null) throw failWith!;
    return (weddings: weddings, hasOwnWedding: hasOwn);
  }
  @override
  Future<WeddingMembership> join(String code) async {
    calls.add('join $code');
    final w = m('joined', WeddingRole.weddingParty);
    weddings = [...weddings, w];
    return w;
  }
  @override
  Future<void> leave(String weddingId) async {
    calls.add('leave $weddingId');
    weddings = weddings.where((w) => w.weddingId != weddingId).toList();
  }
  @override
  Future<void> deleteMyData() async => calls.add('deleteMyData');
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

WeddingMembership m(String id, WeddingRole role, {bool owner = false}) =>
    WeddingMembership(weddingId: id, role: role, isOwner: owner, coupleName: id);

void main() {
  late _FakeAuth auth;
  late _FakeMembers members;
  late AccountProvider account;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    auth = _FakeAuth();
    members = _FakeMembers();
    account = AccountProvider(auth: auth, members: members);
  });

  test('signed out at start: nothing loaded', () async {
    await account.init();
    expect(account.initialized, isTrue);
    expect(account.isSignedIn, isFalse);
    expect(account.weddings, isEmpty);
  });

  test("an unverified email isn't restored as signed in", () async {
    auth.user = _FakeUser('maya', emailVerified: false);
    await account.init();
    expect(account.isSignedIn, isFalse);
  });

  test('someone in one wedding goes straight to it; with several they choose', () async {
    members.weddings = [m('priya', WeddingRole.vendor)];
    await account.signIn('rio@example.com', 'pw');
    expect(account.selected?.weddingId, 'priya');

    members.weddings = [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.guest)];
    await account.signIn('maya@example.com', 'pw');
    expect(account.selected, isNull);
    expect(account.weddings.map((w) => w.weddingId), ['priya', 'lena']);
  });

  test('the wedding open last time is reopened at start, if they still belong to it', () async {
    SharedPreferences.setMockInitialValues({'selected_wedding_id': 'lena'});
    auth.user = _FakeUser('maya');
    members.weddings = [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.guest)];
    await account.init();
    expect(account.selected?.weddingId, 'lena');

    SharedPreferences.setMockInitialValues({'selected_wedding_id': 'gone'});
    final again = AccountProvider(auth: auth, members: members);
    await again.init();
    expect(again.selected, isNull);
  });

  test('choosing a wedding is remembered; going back to the list forgets it', () async {
    members.weddings = [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.guest)];
    await account.signIn('maya@example.com', 'pw');
    await account.select(account.weddings.last);
    expect((await SharedPreferences.getInstance()).getString('selected_wedding_id'), 'lena');
    await account.clearSelection();
    expect(account.selected, isNull);
    expect((await SharedPreferences.getInstance()).getString('selected_wedding_id'), isNull);
  });

  test('refresh keeps the selection in step with a changed role, or drops it when removed', () async {
    members.weddings = [m('priya', WeddingRole.guest), m('lena', WeddingRole.guest)];
    await account.signIn('maya@example.com', 'pw');
    await account.select(account.weddings.first);
    members.weddings = [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.guest)];
    await account.refresh();
    expect(account.selected?.role, WeddingRole.weddingParty);
    members.weddings = [m('lena', WeddingRole.guest)];
    await account.refresh();
    expect(account.selected, isNull);
  });

  test("a couple's new wedding stays selected before the backend lists it", () async {
    await account.signIn('maya@example.com', 'pw');
    await account.startOwnWedding();
    await account.refresh();
    expect(account.selected?.weddingId, 'maya');
    expect(account.selected?.isOwner, isTrue);
  });

  test("the backend's message is shown when the list can't load", () async {
    members.failWith = MembersException('Please sign in.');
    await account.signIn('maya@example.com', 'pw');
    expect(account.error, 'Please sign in.');
    members.failWith = Exception('offline');
    await account.refresh();
    expect(account.error, contains('Could not load your weddings'));
    expect(account.loading, isFalse);
  });

  test('joining opens the joined wedding; leaving goes back to the list', () async {
    members.weddings = [m('priya', WeddingRole.weddingParty), m('lena', WeddingRole.guest)];
    await account.signIn('maya@example.com', 'pw');
    final joined = await account.join('ABCDEFGH');
    expect(joined.weddingId, 'joined');
    expect(account.selected?.weddingId, 'joined');
    await account.leave(joined);
    expect(members.calls, ['join ABCDEFGH', 'leave joined']);
    expect(account.selected, isNull);
    expect(account.weddings.map((w) => w.weddingId), ['priya', 'lena']);
  });

  test('signing out clears everything', () async {
    members.weddings = [m('priya', WeddingRole.vendor)];
    await account.signIn('rio@example.com', 'pw');
    await account.signOut();
    expect([account.isSignedIn, account.weddings, account.selected], [false, isEmpty, null]);
  });

  test('the phone stops getting pushes before signing out, and a failure never blocks it', () async {
    final order = <String>[];
    final withPush = AccountProvider(auth: auth, members: members, beforeSignOut: () async {
      order.add('unregister while ${auth.calls.contains('signOut') ? 'signed out' : 'signed in'}');
    });
    await withPush.signIn('rio@example.com', 'pw');
    await withPush.signOut();
    expect(order, ['unregister while signed in']);
    expect(withPush.isSignedIn, isFalse);

    final failing = AccountProvider(auth: auth, members: members, beforeSignOut: () async => throw Exception('offline'));
    await failing.signIn('rio@example.com', 'pw');
    await failing.signOut();
    expect(failing.isSignedIn, isFalse);
  });

  test('deleting the account checks the password first, then removes their data, then the login', () async {
    members.weddings = [m('priya', WeddingRole.vendor)];
    await account.signIn('rio@example.com', 'pw');
    await expectLater(account.deleteAccount('wrong'), throwsA(isA<AuthException>()));
    expect(members.calls, isEmpty, reason: 'nothing deleted on a wrong password');
    await account.deleteAccount('right');
    expect(members.calls, ['deleteMyData']);
    expect(auth.calls, ['reauthenticate', 'reauthenticate', 'deleteAccount', 'signOut']);
    expect(account.isSignedIn, isFalse);
  });
}
