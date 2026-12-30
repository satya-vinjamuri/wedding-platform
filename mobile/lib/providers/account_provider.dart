import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../models/wedding_role.dart';
import '../services/auth_service.dart';
import '../services/members_service.dart';

/// The signed-in person (couple, wedding party, guest or vendor), the
/// weddings they belong to, and the one they're looking at.
///
/// Guests can still open a wedding by its code without an account; that path
/// stays in [WeddingConfigProvider]. Everything here needs an account.
class AccountProvider extends ChangeNotifier {
  AccountProvider({AuthService? auth, MembersService? members})
      : _auth = auth ?? AuthService(),
        _members = members ?? MembersService();

  final AuthService _auth;
  final MembersService _members;

  static const _prefKeyWedding = 'selected_wedding_id';

  bool _initialized = false;
  User? _user;
  bool _loading = false;
  String? _error;
  List<WeddingMembership> _weddings = const [];
  bool _hasOwnWedding = false;
  WeddingMembership? _selected;

  bool get initialized => _initialized;
  bool get isSignedIn => _user != null;
  String? get uid => _user?.uid;
  String get email => _user?.email ?? '';
  bool get loading => _loading;
  String? get error => _error;
  List<WeddingMembership> get weddings => _weddings;
  bool get hasOwnWedding => _hasOwnWedding;
  WeddingMembership? get selected => _selected;

  /// Restores a signed-in session at app start, and the wedding they last
  /// had open if they still belong to it.
  Future<void> init() async {
    final user = _auth.currentUser;
    if (user != null && user.emailVerified) {
      _user = user;
      await refresh();
      final prefs = await SharedPreferences.getInstance();
      final last = prefs.getString(_prefKeyWedding);
      _selected = _weddings.where((w) => w.weddingId == last).firstOrNull;
      // Someone in exactly one wedding goes straight to it.
      if (_selected == null && _weddings.length == 1) _selected = _weddings.first;
    }
    _initialized = true;
    notifyListeners();
  }

  /// Signs in with email and password. Throws [AuthException].
  Future<void> signIn(String email, String password) async {
    _user = await _auth.login(email, password);
    _selected = null;
    await refresh();
    if (_weddings.length == 1) _selected = _weddings.first;
    notifyListeners();
  }

  /// Signs in with Google. Throws [AuthException] or [GoogleSignInCancelled].
  Future<void> signInWithGoogle() async {
    _user = await _auth.signInWithGoogle();
    _selected = null;
    await refresh();
    if (_weddings.length == 1) _selected = _weddings.first;
    notifyListeners();
  }

  Future<void> signUp({required String email, required String password, required String name}) =>
      _auth.signup(email: email, password: password, name: name);

  /// Reloads the person's weddings from the backend.
  Future<void> refresh() async {
    if (_user == null) return;
    _loading = true;
    _error = null;
    notifyListeners();
    try {
      final result = await _members.myWeddings();
      _weddings = result.weddings;
      _hasOwnWedding = result.hasOwnWedding;
      // Keep the selection in step: role may have changed, or they were removed.
      if (_selected != null) {
        _selected = _weddings.where((w) => w.weddingId == _selected!.weddingId).firstOrNull ??
            (_selected!.isOwner ? _selected : null);
      }
    } on MembersException catch (e) {
      _error = e.message;
    } catch (_) {
      _error = 'Could not load your weddings. Pull down to try again.';
    }
    _loading = false;
    notifyListeners();
  }

  Future<void> select(WeddingMembership wedding) async {
    _selected = wedding;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefKeyWedding, wedding.weddingId);
  }

  /// Back to the wedding switcher.
  Future<void> clearSelection() async {
    _selected = null;
    notifyListeners();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefKeyWedding);
  }

  /// A couple starting their own wedding in the app.
  Future<void> startOwnWedding() async {
    if (_user == null) return;
    await select(WeddingMembership.newOwnWedding(_user!.uid));
  }

  /// Joins with an invitation code and opens that wedding. Throws
  /// [MembersException] with a message to show.
  Future<WeddingMembership> join(String code) async {
    final joined = await _members.join(code);
    await refresh();
    final wedding = _weddings.where((w) => w.weddingId == joined.weddingId).firstOrNull ?? joined;
    await select(wedding);
    return wedding;
  }

  Future<void> leave(WeddingMembership wedding) async {
    await _members.leave(wedding.weddingId);
    await clearSelection();
    await refresh();
  }

  Future<void> signOut() async {
    await _auth.signOut();
    _user = null;
    _weddings = const [];
    _hasOwnWedding = false;
    _selected = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_prefKeyWedding);
    notifyListeners();
  }

  /// Deletes the account: first their place in every wedding (and, for a
  /// couple, their wedding's people and chats), then the login and the rest.
  /// Throws [AuthException] or [MembersException].
  Future<void> deleteAccount(String password) async {
    await _auth.reauthenticate(password);
    await _members.deleteMyData();
    await _auth.deleteAccount(password);
    await signOut();
  }
}
