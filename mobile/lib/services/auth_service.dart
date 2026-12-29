import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';

/// Thin wrapper around Firebase Auth for the couple/owner login path.
///
/// Mirrors `src/lib/authService.ts` on the web designer so a couple's
/// weddesigner.io account works unmodified in the app: same Firebase
/// project, same email/password credentials, same "must verify email"
/// rule before the app will treat them as logged in.
///
/// Google sign-in is intentionally not implemented yet — it needs extra
/// native setup (SHA-1 fingerprints registered with Firebase, iOS URL
/// schemes) beyond what's needed to get email/password login testable
/// end-to-end. Email/password covers the couple side of E2E testing.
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

  Future<void> signOut() => _auth.signOut();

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
