import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_storage/firebase_storage.dart';
import 'package:google_sign_in/google_sign_in.dart';

/// Thin wrapper around Firebase Auth for the couple/owner login path.
///
/// Mirrors `src/lib/authService.ts` on the web designer so a couple's
/// weddesigner.io account works unmodified in the app: same Firebase
/// project, same email/password credentials, same "must verify email"
/// rule before the app will treat them as logged in.
///
/// Google sign-in matches the website's "Continue with Google": the same
/// Firebase account, and a `users/{uid}` profile written on first sign-in.
/// iOS needs the REVERSED_CLIENT_ID URL scheme (ios/Runner/Info.plist);
/// Android needs the app's SHA-1 registered in Firebase.
class AuthService {
  AuthService({FirebaseAuth? auth, FirebaseFirestore? firestore})
      : _auth = auth ?? FirebaseAuth.instance,
        _firestore = firestore ?? FirebaseFirestore.instance;

  final FirebaseAuth _auth;
  final FirebaseFirestore _firestore;

  User? get currentUser => _auth.currentUser;

  Stream<User?> get authStateChanges => _auth.authStateChanges();

  /// Logs in with email/password. Throws [AuthException] with a
  /// user-facing message on failure, matching the web app's behavior
  /// (including refusing login until the email is verified).
  Future<User> login(String email, String password) async {
    try {
      final credential = await _auth.signInWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
      final user = credential.user;
      if (user == null) {
        throw const AuthException('Something went wrong. Please try again.');
      }
      if (!user.emailVerified) {
        // Refresh in case verification happened in another session/tab.
        await user.reload();
        if (!(_auth.currentUser?.emailVerified ?? false)) {
          throw const AuthException(
            'Please verify your email before logging in.',
          );
        }
      }
      return _auth.currentUser!;
    } on FirebaseAuthException catch (e) {
      throw AuthException(_messageForCode(e.code));
    }
  }

  /// Signs up with email/password, matching the web signup flow: creates
  /// the auth user, writes a `users/{uid}` profile doc, and sends a
  /// verification email. The couple still can't log in until verified.
  Future<void> signup({
    required String email,
    required String password,
    required String name,
    bool updatesOptIn = false,
  }) async {
    try {
      final credential = await _auth.createUserWithEmailAndPassword(
        email: email.trim(),
        password: password,
      );
      final user = credential.user;
      if (user == null) {
        throw const AuthException('Something went wrong. Please try again.');
      }

      await _firestore.collection('users').doc(user.uid).set({
        'name': name,
        'email': email.trim(),
        'updatesOptIn': updatesOptIn,
        'createdAt': DateTime.now().toIso8601String(),
        'watchedTutorial': false,
      });

      await user.sendEmailVerification();

      // Don't leave the newly-created (unverified) user signed in — force
      // them through the login screen once verified, same as web.
      await _auth.signOut();
    } on FirebaseAuthException catch (e) {
      throw AuthException(_messageForCode(e.code));
    }
  }

  /// Signs in with a Google account. Throws [AuthException] with a
  /// user-facing message, or [GoogleSignInCancelled] if they backed out.
  Future<User> signInWithGoogle() async {
    final GoogleSignInAccount? account;
    try {
      account = await _google.signIn();
    } catch (e) {
      throw const AuthException("Couldn't open Google sign-in. Please try again.");
    }
    if (account == null) throw const GoogleSignInCancelled();

    try {
      final tokens = await account.authentication;
      final result = await _auth.signInWithCredential(GoogleAuthProvider.credential(
        idToken: tokens.idToken,
        accessToken: tokens.accessToken,
      ));
      final user = result.user;
      if (user == null) throw const AuthException('Something went wrong. Please try again.');

      // Same profile the website writes for Google sign-ins; createdAt only
      // the first time so later sign-ins don't overwrite it.
      await _firestore.collection('users').doc(user.uid).set({
        'name': user.displayName ?? '',
        'email': user.email ?? '',
        'provider': 'google',
        if (result.additionalUserInfo?.isNewUser ?? false) ...{
          'updatesOptIn': false,
          'createdAt': DateTime.now().toIso8601String(),
          'watchedTutorial': false,
        },
      }, SetOptions(merge: true));
      return user;
    } on FirebaseAuthException catch (e) {
      await _google.signOut().catchError((_) => null);
      throw AuthException(_messageForCode(e.code));
    }
  }

  // Created on first use, so tests that never touch Google don't need it.
  GoogleSignIn get _google => _googleSignIn ??= GoogleSignIn(scopes: const ['email']);
  GoogleSignIn? _googleSignIn;

  /// Signs out of WedDesigner, and of Google so the next sign-in can pick
  /// another account.
  Future<void> signOut() async {
    await _auth.signOut();
    if (_googleSignIn != null) await _googleSignIn!.signOut().catchError((_) => null);
  }

  /// Permanently deletes the signed-in couple's account, as the web Account
  /// page does: the wedding (so the site and RSVPs stop at once), its guest
  /// list and photos, the profile, then the login itself.
  ///
  /// Firebase only deletes logins that signed in recently, so the couple
  /// re-enters their password first. Throws [AuthException] on failure.
  Future<void> deleteAccount(String password) async {
    await reauthenticate(password);
    final user = _auth.currentUser!;

    final uid = user.uid;
    final wedding = _firestore.collection('weddingApps').doc(uid);
    await wedding.delete().catchError((_) {});
    try {
      final guests = await wedding.collection('guests').get();
      for (final g in guests.docs) {
        await g.reference.delete();
      }
    } catch (_) {}
    await _deleteFolder(FirebaseStorage.instance.ref('weddingApps/$uid'));
    await _firestore.collection('users').doc(uid).delete().catchError((_) {});

    try {
      await user.delete();
    } on FirebaseAuthException catch (e) {
      throw AuthException(_messageForCode(e.code));
    }
  }

  /// Checks the password again, as Firebase requires before deleting a
  /// login. Throws [AuthException].
  Future<void> reauthenticate(String password) async {
    final user = _auth.currentUser;
    if (user == null || user.email == null) {
      throw const AuthException('Please log in again, then delete your account.');
    }
    try {
      await user.reauthenticateWithCredential(
        EmailAuthProvider.credential(email: user.email!, password: password),
      );
    } on FirebaseAuthException catch (e) {
      throw AuthException(_messageForCode(e.code));
    }
  }

  Future<void> _deleteFolder(Reference folder) async {
    try {
      final list = await folder.listAll();
      for (final item in list.items) {
        await item.delete().catchError((_) {});
      }
      for (final sub in list.prefixes) {
        await _deleteFolder(sub);
      }
    } catch (_) {}
  }

  String _messageForCode(String code) {
    switch (code) {
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential':
        return 'Incorrect email or password.';
      case 'email-already-in-use':
        return 'An account already exists for that email.';
      case 'weak-password':
        return 'Password is too weak.';
      case 'invalid-email':
        return 'That email address looks invalid.';
      case 'too-many-requests':
        return 'Too many attempts. Please wait and try again.';
      default:
        return 'Something went wrong. Please try again.';
    }
  }
}

class AuthException implements Exception {
  final String message;
  const AuthException(this.message);

  @override
  String toString() => message;
}

/// The person closed Google's sign-in sheet without choosing an account.
class GoogleSignInCancelled implements Exception {
  const GoogleSignInCancelled();
}
