import 'dart:async';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:local_auth/local_auth.dart';

import 'common/layout/layout.dart';
import 'common/layout/wedding_shell.dart';
import 'models/wedding_config.dart';
import 'providers/account_provider.dart';
import 'providers/wedding_config_provider.dart';
import 'services/members_service.dart' show wakeBackend;
import 'services/push_service.dart';
import 'theme/brand.dart';
import 'theme/wedding_theme.dart';
import 'screens/home_screen.dart';
import 'screens/account/account_menu.dart';
import 'screens/account/wedding_hub_screen.dart';
import 'screens/account/wedding_switcher_screen.dart';

// ─────────────────────────────────────────────────────────────────────────────
// Entry point
// ─────────────────────────────────────────────────────────────────────────────

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  wakeBackend();

  // Initialize Firebase.
  // Requires google-services.json (Android) and GoogleService-Info.plist (iOS)
  // to be placed in their respective platform directories.
  await Firebase.initializeApp();
  await useLocalEmulatorsIfAsked();

  // Push notifications: not awaited, so the app never waits on them.
  final push = PushService.instance;
  if (!useFirebaseEmulators) {
    unawaited(push.start());
    unawaited(showPushesInForeground());
  }

  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider(create: (_) {
          final weddings = WeddingConfigProvider();
          // Follow the open wedding's announcements.
          String? following;
          weddings.addListener(() {
            if (weddings.weddingId == following) return;
            following = weddings.weddingId;
            if (!useFirebaseEmulators) unawaited(push.followWedding(following));
          });
          return weddings;
        }),
        ChangeNotifierProvider(create: (_) => AccountProvider(beforeSignOut: push.unregister)),
      ],
      child: const WeddingApp(),
    ),
  );
}

/// For local testing only: `--dart-define=USE_FIREBASE_EMULATORS=true` sends
/// sign-in and Firestore to the Firebase emulators on this machine instead of
/// the live project (see tests/firebase/README.md). Off in every normal build.
const bool useFirebaseEmulators = bool.fromEnvironment('USE_FIREBASE_EMULATORS');
const String _emulatorHost = String.fromEnvironment('EMULATOR_HOST', defaultValue: 'localhost');

Future<void> useLocalEmulatorsIfAsked() async {
  if (!useFirebaseEmulators) return;
  FirebaseFirestore.instance.useFirestoreEmulator(_emulatorHost, 8180);
  await FirebaseAuth.instance.useAuthEmulator(_emulatorHost, 9199);
}

// ─────────────────────────────────────────────────────────────────────────────
// Root app widget — theme is dynamic, driven by WeddingConfig
// ─────────────────────────────────────────────────────────────────────────────

class WeddingApp extends StatelessWidget {
  const WeddingApp({super.key});

  @override
  Widget build(BuildContext context) {
    // Watch config so the theme updates if the couple changes colors
    final configProvider = context.watch<WeddingConfigProvider>();
    final config = configProvider.config;

    return MaterialApp(
      title: config?.appName ?? 'WedDesigner',
      // Viewing a wedding (guests and members): the couple's own style, as
      // on their website. Building it (the couple's builder) and everything
      // else: WedDesigner's look, as on weddesigner.io.
      theme: config != null && !configProvider.isOwnerMode
          ? WeddingTheme.buildFrom(config)
          : Brand.theme(),
      // Switch looks at once when moving between weddings (or into the
      // builder): the two themes' text styles can't be blended, and a
      // half-blended frame is what made switching feel janky.
      themeAnimationDuration: Duration.zero,
      home: const AppShell(),
      debugShowCheckedModeBanner: false,
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// AppShell — decides which top-level screen to show based on app state
// ─────────────────────────────────────────────────────────────────────────────

class AppShell extends StatefulWidget {
  const AppShell({super.key});

  @override
  State<AppShell> createState() => _AppShellState();
}

class _AppShellState extends State<AppShell> {
  bool _initialized = false;
  String? _restoredSlug;

  @override
  void initState() {
    super.initState();
    // After the first frame: restoring notifies the providers this widget
    // is listening to, which can't happen while it is being built.
    WidgetsBinding.instance.addPostFrameCallback((_) => _restoreSession());
  }

  Future<void> _restoreSession() async {
    final provider = context.read<WeddingConfigProvider>();
    final account = context.read<AccountProvider>();

    // A signed-in person (couple, wedding party, guest or vendor) takes
    // priority over a remembered guest code: they get their weddings.
    await account.init();
    if (!account.isSignedIn) {
      _restoredSlug = await provider.tryRestoreLastWedding();
    }

    if (!mounted) return;
    setState(() {
      _initialized = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    if (!_initialized) {
      return const Scaffold(
        body: Center(child: CircularProgressIndicator()),
      );
    }

    final configProvider = context.watch<WeddingConfigProvider>();
    final account = context.watch<AccountProvider>();

    final viewingByCode = configProvider.isViewingByCode && configProvider.isLoaded && configProvider.config != null;

    // Signed in: the wedding switcher, or the wedding they picked. Their
    // role there decides what they see (chats, people, editing). A wedding
    // they opened by its code shows as a guest sees it, with the way back
    // to their weddings.
    if (account.isSignedIn) {
      final selected = account.selected;
      if (selected != null) {
        return WeddingHubScreen(
          key: ValueKey('${selected.weddingId}/${selected.role.wire}'),
          membership: selected,
        );
      }
      if (viewingByCode) {
        return AuthGate(
          key: ValueKey('code/${configProvider.currentSlug}'),
          config: configProvider.config!,
          signedIn: true,
        );
      }
      return const WeddingSwitcherScreen();
    }

    // Guest without an account: opened a wedding by its code; go through
    // the password gate.
    if (viewingByCode) {
      return AuthGate(key: ValueKey('code/${configProvider.currentSlug}'), config: configProvider.config!);
    }

    // Otherwise show the entry screen (with pre-filled slug if we have one,
    // in which case we auto-load it instead of waiting for a tap).
    return HomeScreen(prefilledSlug: _restoredSlug);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// AuthGate — optional password protection, now reads from WeddingConfig
// ─────────────────────────────────────────────────────────────────────────────

class AuthGate extends StatefulWidget {
  final WeddingConfig config;

  /// Signed in and looking at a wedding by its code: leaving goes back to
  /// their weddings instead of the start screen, and keeps them signed in.
  final bool signedIn;
  const AuthGate({super.key, required this.config, this.signedIn = false});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> {
  bool _isAuthenticated = false;
  bool _isAdmin = false;
  final _passwordController = TextEditingController();
  final _localAuth = LocalAuthentication();
  static const _sessionTimeout = Duration(minutes: 15);

  bool get _passwordRequired =>
      widget.config.enablePassword && widget.config.appPassword.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _checkStoredAuth();
  }

  @override
  void dispose() {
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _checkStoredAuth() async {
    if (!_passwordRequired) {
      setState(() => _isAuthenticated = true);
      return;
    }

    final prefs = await SharedPreferences.getInstance();
    final storedAuth = prefs.getBool('isAuthenticated') ?? false;
    final storedAdmin = prefs.getBool('isAdmin') ?? false;
    final timestamp = prefs.getInt('authTimestamp');

    final now = DateTime.now();
    final lastAuth = timestamp != null
        ? DateTime.fromMillisecondsSinceEpoch(timestamp)
        : DateTime.fromMillisecondsSinceEpoch(0);

    if (storedAuth && now.difference(lastAuth) < _sessionTimeout) {
      setState(() {
        _isAuthenticated = true;
        _isAdmin = storedAdmin;
      });
    } else if (await _tryBiometric()) {
      await _persistSession(isAdmin: storedAdmin);
      setState(() {
        _isAuthenticated = true;
        _isAdmin = storedAdmin;
      });
    } else {
      // Session expired: forget only the password session. Keep the saved
      // wedding code (and anything else) so the guest lands back here.
      await prefs.remove('isAuthenticated');
      await prefs.remove('isAdmin');
      await prefs.remove('authTimestamp');
    }
  }

  Future<bool> _tryBiometric() async {
    try {
      final canAuth =
          await _localAuth.canCheckBiometrics || await _localAuth.isDeviceSupported();
      if (!canAuth) return false;
      return await _localAuth.authenticate(
        localizedReason: 'Authenticate to access the wedding app',
        options: const AuthenticationOptions(biometricOnly: true),
      );
    } catch (_) {
      return false;
    }
  }

  Future<void> _persistSession({bool isAdmin = false}) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool('isAuthenticated', true);
    await prefs.setBool('isAdmin', isAdmin);
    await prefs.setInt('authTimestamp', DateTime.now().millisecondsSinceEpoch);
  }

  void _exit() {
    final provider = context.read<WeddingConfigProvider>();
    if (widget.signedIn) {
      provider.closeViewedWedding();
    } else {
      provider.clearWedding();
    }
  }

  Future<void> _validatePassword() async {
    final entered = _passwordController.text;
    // Check guest password
    if (entered == widget.config.appPassword) {
      await _persistSession(isAdmin: false);
      setState(() {
        _isAuthenticated = true;
        _isAdmin = false;
      });
      return;
    }
    // Check admin password
    if (widget.config.enableAdminPassword &&
        entered == widget.config.adminAppPassword) {
      await _persistSession(isAdmin: true);
      setState(() {
        _isAuthenticated = true;
        _isAdmin = true;
      });
      return;
    }
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Incorrect password. Please try again.'),
          backgroundColor: Brand.danger,
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isAuthenticated || !_passwordRequired) {
      return AdminProvider(
        isAdmin: _isAdmin,
        child: WeddingShell(
          membership: null,
          signedIn: widget.signedIn,
          onExit: _exit,
          exitLabel: widget.signedIn ? 'Your weddings' : 'Find a different wedding',
        ),
      );
    }

    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32.0),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                widget.config.coupleName,
                style: Brand.serif(
                  fontSize: 22,
                  fontWeight: FontWeight.bold,
                ),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 8),
              Text(
                'Enter the access password',
                style: TextStyle(
                  fontSize: 14,
                  color: Brand.mutedInk,
                ),
              ),
              const SizedBox(height: 24),
              TextField(
                controller: _passwordController,
                obscureText: true,
                decoration: const InputDecoration(
                  border: OutlineInputBorder(),
                  labelText: 'Password',
                ),
              ),
              const SizedBox(height: 16),
              SizedBox(
                width: double.infinity,
                child: ElevatedButton(
                  onPressed: _validatePassword,
                  style: ElevatedButton.styleFrom(
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: const Text('Enter'),
                ),
              ),
              const SizedBox(height: 12),
              TextButton(
                onPressed: _exit,
                child: Text(widget.signedIn ? '← Your weddings' : '← Find a different wedding'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// AdminProvider — passes admin flag down the widget tree
// ─────────────────────────────────────────────────────────────────────────────

class AdminProvider extends InheritedWidget {
  final bool isAdmin;

  const AdminProvider({
    super.key,
    required this.isAdmin,
    required super.child,
  });

  static AdminProvider? of(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<AdminProvider>();

  @override
  bool updateShouldNotify(AdminProvider oldWidget) =>
      isAdmin != oldWidget.isAdmin;
}

// ─────────────────────────────────────────────────────────────────────────────
// WeddingHomePage — fully data-driven, no more placeholders
// ─────────────────────────────────────────────────────────────────────────────

class WeddingHomePage extends StatefulWidget {
  final WeddingConfig config;
  const WeddingHomePage({super.key, required this.config});

  @override
  State<WeddingHomePage> createState() => _WeddingHomePageState();
}

class _WeddingHomePageState extends State<WeddingHomePage> {
  static const _weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  static const _months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];

  /// "Friday, June 12, 2099", as the website writes it.
  static String _longDate(DateTime d) => '${_weekdays[d.weekday - 1]}, ${_months[d.month - 1]} ${d.day}, ${d.year}';

  /// The website's countdown: whole days, worked out once (no ticking).
  static String _daysToGo(DateTime day) {
    final today = DateTime.now();
    final days = DateTime(day.year, day.month, day.day).difference(DateTime(today.year, today.month, today.day)).inDays;
    if (days > 1) return '$days days to go';
    if (days == 1) return 'Tomorrow!';
    if (days == 0) return "Today's the day!";
    return 'Just married';
  }

  @override
  Widget build(BuildContext context) {
    final config = widget.config;
    final style = SiteStyle.of(context);
    final day = config.weddingDateTime;
    final names = [config.brideName, config.groomName].where((n) => n.trim().isNotEmpty).toList();
    final when = [if (day != null) _longDate(day), if (config.weddingLocation.trim().isNotEmpty) config.weddingLocation]
        .join(' · ');
    final photo = config.enableSaveDate ? config.saveTheDateImageUrl.trim() : '';

    final shell = WeddingShellScope.of(context);

    return Layout(
      title: 'Home',
      body: SafeArea(
        bottom: false,
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(24, shell?.signedIn == true ? 0 : 48, 24, 32),
          child: Column(
            children: [
              // Signed in: back to their weddings, and their account.
              if (shell?.signedIn == true)
                Padding(
                  padding: const EdgeInsets.only(bottom: 24),
                  child: Row(children: [
                    TextButton.icon(
                      key: const ValueKey('home-exit'),
                      onPressed: shell!.onExit,
                      icon: Icon(Icons.swap_horiz, color: style.ink),
                      label: Text(shell.exitLabel, style: TextStyle(color: style.ink)),
                    ),
                    const Spacer(),
                    AccountMenuButton(color: style.ink),
                  ]),
                ),
              Text("WE'RE GETTING MARRIED", style: style.eyebrow(), textAlign: TextAlign.center),
              const SizedBox(height: 20),
              Text.rich(
                TextSpan(children: [
                  TextSpan(text: names.isNotEmpty ? names.first : 'Our wedding'),
                  if (names.length == 2) ...[
                    TextSpan(text: ' & ', style: TextStyle(color: style.ink.withValues(alpha: 0.6))),
                    TextSpan(text: names[1]),
                  ],
                ]),
                textAlign: TextAlign.center,
                style: style.display(fontSize: 44, height: 1.1),
              ),
              if (when.isNotEmpty) ...[
                const SizedBox(height: 20),
                Text(when, textAlign: TextAlign.center, style: TextStyle(fontSize: 16, color: style.ink, height: 1.4)),
              ],
              if (config.enableCountdown && day != null) ...[
                const SizedBox(height: 20),
                Text(_daysToGo(day).toUpperCase(), style: style.eyebrow().copyWith(color: style.ink.withValues(alpha: 0.7))),
              ],
              if (config.enableRSVP) ...[
                const SizedBox(height: 28),
                ElevatedButton(
                  key: const ValueKey('home-rsvp'),
                  onPressed: () => shell?.openTab('RSVP'),
                  child: const Text('RSVP'),
                ),
              ],
              if (photo.isNotEmpty) ...[
                const SizedBox(height: 40),
                ClipRRect(
                  borderRadius: BorderRadius.circular(24),
                  child: CachedNetworkImage(
                    imageUrl: photo,
                    fit: BoxFit.cover,
                    width: double.infinity,
                    memCacheWidth: (MediaQuery.of(context).size.width * MediaQuery.of(context).devicePixelRatio).round(),
                    placeholder: (_, __) => AspectRatio(aspectRatio: 4 / 3, child: ColoredBox(color: style.card)),
                    errorWidget: (_, __, ___) => const SizedBox.shrink(),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
