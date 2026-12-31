import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../main.dart' show WeddingHomePage;
import '../../models/wedding_role.dart';
import '../../providers/wedding_config_provider.dart';
import '../../screens/account/account_menu.dart';
import '../../screens/account/people_screen.dart';
import '../../screens/account/wedding_switcher_screen.dart' show RoleChip;
import '../../screens/builder/builder_shell.dart';
import '../../screens/chats/chat_list_screen.dart';
import '../../theme/brand.dart';
import '../../theme/wedding_theme.dart';
import 'layout.dart';

/// What screens inside a wedding can ask of it: open one of its tabs, or
/// leave the wedding (back to "Your weddings", or to finding another one).
class WeddingShellScope extends InheritedWidget {
  final void Function(String tab) openTab;
  final VoidCallback onExit;
  final String exitLabel;

  /// Signed in: the home tab shows the way back to their weddings and their
  /// account. Guests without an account find these under More.
  final bool signedIn;

  const WeddingShellScope({
    super.key,
    required this.openTab,
    required this.onExit,
    required this.exitLabel,
    required this.signedIn,
    required super.child,
  });

  static WeddingShellScope? of(BuildContext context) => context.dependOnInheritedWidgetOfExactType<WeddingShellScope>();

  @override
  bool updateShouldNotify(WeddingShellScope old) => exitLabel != old.exitLabel || signedIn != old.signedIn;
}

class _Tab {
  final String id;
  final IconData icon;
  final String label;
  final Widget Function() root;
  const _Tab(this.id, this.icon, this.label, this.root);
}

/// One wedding, once someone is in it: tabs along the bottom (Home,
/// Schedule, RSVP, Chats for members, and More for everything else). Each
/// tab keeps its own pages, so going deeper and coming back always works,
/// and switching tabs never stacks one page on another.
class WeddingShell extends StatefulWidget {
  /// The signed-in person's place in this wedding, or null for a guest
  /// looking at it by its code.
  final WeddingMembership? membership;
  final bool signedIn;
  final VoidCallback onExit;
  final String exitLabel;
  final VoidCallback? onLeave;

  const WeddingShell({
    super.key,
    required this.membership,
    required this.signedIn,
    required this.onExit,
    required this.exitLabel,
    this.onLeave,
  });

  static const home = 'home';
  static const more = 'more';

  @override
  State<WeddingShell> createState() => _WeddingShellState();
}

class _WeddingShellState extends State<WeddingShell> {
  final Map<String, GlobalKey<NavigatorState>> _keys = {};
  final Map<String, _TabObserver> _observers = {};
  final Set<String> _visited = {WeddingShell.home};
  String _current = WeddingShell.home;
  List<_Tab> _shown = const [];

  List<_Tab> _tabs(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final pages = weddingPages(config);
    WeddingPage? page(String label) => pages.where((p) => p.label == label).firstOrNull;
    final schedule = page('Schedule');
    final rsvp = page('RSVP');
    final m = widget.membership;
    return [
      _Tab(WeddingShell.home, Icons.home_outlined, 'Home', () => const _HomeTab()),
      if (schedule != null) _Tab('Schedule', schedule.icon, 'Schedule', schedule.screenBuilder),
      if (rsvp != null) _Tab('RSVP', rsvp.icon, 'RSVP', rsvp.screenBuilder),
      if (m != null && m.role.hasChats) _Tab('chats', Icons.chat_bubble_outline, 'Chats', () => ChatListScreen(membership: m)),
      _Tab(
        WeddingShell.more,
        Icons.menu,
        'More',
        () => _MoreScreen(membership: m, signedIn: widget.signedIn, onExit: widget.onExit, exitLabel: widget.exitLabel, onLeave: widget.onLeave),
      ),
    ];
  }

  GlobalKey<NavigatorState> _key(String id) => _keys.putIfAbsent(id, () => GlobalKey<NavigatorState>(debugLabel: 'tab $id'));

  void _changed() {
    // Route changes happen mid-frame; rebuild after it so back is up to date.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) setState(() {});
    });
  }

  void _select(String id) {
    if (id == _current) {
      // Tapping the open tab again goes back to its first page.
      _key(id).currentState?.popUntil((r) => r.isFirst);
      return;
    }
    setState(() {
      _current = id;
      _visited.add(id);
    });
  }

  /// Opens a tab from inside a page (Home's RSVP button). A part that isn't
  /// its own tab opens from More.
  void _openTab(String id) {
    if (_shown.any((t) => t.id == id)) return _select(id);
    final page = weddingPages(context.read<WeddingConfigProvider>().config).where((p) => p.label == id).firstOrNull;
    if (page == null) return;
    _select(WeddingShell.more);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _key(WeddingShell.more).currentState?.push(MaterialPageRoute(builder: (_) => page.screenBuilder()));
    });
  }

  @override
  Widget build(BuildContext context) {
    final tabs = _shown = _tabs(context);
    // A tab the couple has since turned off: back to Home.
    if (!tabs.any((t) => t.id == _current)) _current = WeddingShell.home;
    final index = tabs.indexWhere((t) => t.id == _current);
    final nav = _keys[_current]?.currentState;
    final canGoBack = nav?.canPop() ?? false;
    final style = SiteStyle.of(context);
    final keyboardOpen = MediaQuery.of(context).viewInsets.bottom > 0;

    return WeddingShellScope(
      openTab: _openTab,
      onExit: widget.onExit,
      exitLabel: widget.exitLabel,
      signedIn: widget.signedIn,
      child: PopScope(
        // Back (Android's button, or a swipe from the edge) steps back within
        // the open tab, then to Home; only Home's first page lets it out.
        canPop: !canGoBack && _current == WeddingShell.home,
        onPopInvokedWithResult: (didPop, _) {
          if (didPop) return;
          if (canGoBack) {
            nav!.maybePop();
          } else if (_current != WeddingShell.home) {
            _select(WeddingShell.home);
          }
        },
        child: Scaffold(
          resizeToAvoidBottomInset: false,
          backgroundColor: style.bg,
          body: IndexedStack(
            index: index,
            children: [
              for (final t in tabs)
                KeyedSubtree(
                  key: ValueKey(t.id),
                  child: !_visited.contains(t.id)
                      ? const SizedBox.shrink()
                      : TickerMode(
                          enabled: t.id == _current,
                          child: HeroControllerScope.none(
                            child: Navigator(
                              key: _key(t.id),
                              observers: [_observers.putIfAbsent(t.id, () => _TabObserver(_changed))],
                              onGenerateRoute: (_) => MaterialPageRoute(builder: (_) => t.root()),
                            ),
                          ),
                        ),
                ),
            ],
          ),
          bottomNavigationBar: keyboardOpen ? null : _TabBar(tabs: tabs, current: _current, onSelect: _select),
        ),
      ),
    );
  }
}

class _TabObserver extends NavigatorObserver {
  _TabObserver(this.onChange);
  final VoidCallback onChange;
  @override
  void didPush(Route route, Route? previousRoute) => onChange();
  @override
  void didPop(Route route, Route? previousRoute) => onChange();
  @override
  void didRemove(Route route, Route? previousRoute) => onChange();
  @override
  void didReplace({Route? newRoute, Route? oldRoute}) => onChange();
}

class _TabBar extends StatelessWidget {
  final List<_Tab> tabs;
  final String current;
  final ValueChanged<String> onSelect;
  const _TabBar({required this.tabs, required this.current, required this.onSelect});

  @override
  Widget build(BuildContext context) {
    final style = SiteStyle.of(context);
    return DecoratedBox(
      decoration: BoxDecoration(color: style.bg, border: Border(top: BorderSide(color: style.line))),
      child: SafeArea(
        top: false,
        child: Row(
          children: [
            for (final t in tabs)
              Expanded(
                child: Semantics(
                  selected: t.id == current,
                  button: true,
                  label: t.label,
                  excludeSemantics: true,
                  child: InkWell(
                    key: ValueKey('tab-${t.id}'),
                    onTap: () => onSelect(t.id),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      child: Column(mainAxisSize: MainAxisSize.min, children: [
                        Icon(t.icon, size: 22, color: t.id == current ? style.ink : style.ink.withValues(alpha: 0.55)),
                        const SizedBox(height: 3),
                        Text(
                          t.label,
                          maxLines: 1,
                          overflow: TextOverflow.fade,
                          softWrap: false,
                          style: TextStyle(
                            fontFamily: Brand.sans,
                            fontSize: 11,
                            color: t.id == current ? style.ink : style.ink.withValues(alpha: 0.55),
                            fontWeight: t.id == current ? FontWeight.w600 : FontWeight.w400,
                          ),
                        ),
                      ]),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}

/// Home always shows the wedding as it is now (the couple may edit it).
class _HomeTab extends StatelessWidget {
  const _HomeTab();

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    if (config == null) return const Center(child: CircularProgressIndicator());
    return WeddingHomePage(config: config);
  }
}

/// Everything that isn't its own tab: the rest of the wedding, the
/// member's tools, and the way out.
class _MoreScreen extends StatelessWidget {
  final WeddingMembership? membership;
  final bool signedIn;
  final VoidCallback onExit;
  final String exitLabel;
  final VoidCallback? onLeave;

  const _MoreScreen({
    required this.membership,
    required this.signedIn,
    required this.onExit,
    required this.exitLabel,
    this.onLeave,
  });

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<WeddingConfigProvider>();
    final config = provider.config;
    final pages = weddingPages(config).where((p) => p.label != 'Schedule' && p.label != 'RSVP').toList();
    final m = membership;
    final style = SiteStyle.of(context);

    Widget heading(String text) => Padding(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 8),
          child: Text(text.toUpperCase(), style: style.eyebrow()),
        );
    Widget tile(IconData icon, String title, VoidCallback onTap, {String? subtitle, Color? color, Key? key}) => ListTile(
          key: key,
          leading: Icon(icon, color: color ?? style.ink),
          title: Text(title, style: TextStyle(color: color ?? style.ink)),
          subtitle: subtitle == null ? null : Text(subtitle, style: TextStyle(color: style.soft)),
          trailing: color == null ? Icon(Icons.chevron_right, color: style.soft) : null,
          onTap: onTap,
        );
    void open(Widget Function() screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen()));

    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: Layout(
        title: 'More',
        body: ListView(
          padding: const EdgeInsets.only(bottom: 24),
          children: [
            // Their part in this wedding.
            if (m != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                child: Row(children: [
                  RoleChip(role: m.role),
                  const SizedBox(width: 8),
                  Flexible(child: Text(m.role.youAre, style: TextStyle(color: style.soft))),
                ]),
              ),
            if (pages.isNotEmpty) ...[
              heading('The wedding'),
              for (final p in pages) tile(p.icon, p.label, () => open(p.screenBuilder), key: ValueKey('more-${p.label}')),
            ],
            if (m != null && (m.role.canManagePeople || m.role.canEditWedding)) ...[
              heading('Planning'),
              if (m.role.canManagePeople)
                tile(Icons.people_outline, 'People', () => open(() => PeopleScreen(membership: m)),
                    subtitle: 'Invite the wedding party, guests and vendors'),
              if (m.role.canEditWedding && config != null)
                tile(
                  Icons.edit_outlined,
                  'Edit wedding',
                  // The builder is its own full-screen space, with its own back.
                  () => Navigator.of(context, rootNavigator: true)
                      .push(MaterialPageRoute(builder: (_) => BuilderShell(config: config))),
                  subtitle: m.isOwner ? 'Build your site and app' : "You're a creator: edit the site, app and guest list",
                ),
            ],
            heading(signedIn ? 'You' : 'Somewhere else?'),
            tile(signedIn ? Icons.swap_horiz : Icons.search, exitLabel, onExit, key: const ValueKey('more-exit')),
            if (onLeave != null) tile(Icons.exit_to_app, 'Leave this wedding', onLeave!, color: Brand.danger),
            if (signedIn) ...[
              tile(Icons.logout, 'Log out', () => signOutEverywhere(context)),
              tile(Icons.delete_forever, 'Delete account',
                  () => showDialog<void>(context: context, builder: (_) => const DeleteAccountDialog()),
                  color: Brand.danger),
            ],
          ],
        ),
      ),
    );
  }
}
