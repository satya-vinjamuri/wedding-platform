import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../main.dart' show AdminProvider, WeddingHomePage;
import '../../models/wedding_role.dart';
import '../../providers/account_provider.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/members_service.dart';
import '../builder/builder_shell.dart';
import '../chats/chat_list_screen.dart';
import 'account_menu.dart';
import 'people_screen.dart';
import 'wedding_switcher_screen.dart';

/// One wedding, as the signed-in person's role there allows: everyone can
/// view it; the couple and wedding party have chats; the couple manage
/// people; the account that made it can edit it.
class WeddingHubScreen extends StatefulWidget {
  final WeddingMembership membership;
  const WeddingHubScreen({super.key, required this.membership});

  @override
  State<WeddingHubScreen> createState() => _WeddingHubScreenState();
}

class _WeddingHubScreenState extends State<WeddingHubScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  void _load() {
    context
        .read<WeddingConfigProvider>()
        .loadForMember(
          widget.membership.weddingId,
          isOwner: widget.membership.isOwner,
          canEdit: widget.membership.role.canEditWedding,
        );
  }

  Future<void> _switch() async {
    context.read<WeddingConfigProvider>().unloadMemberWedding();
    await context.read<AccountProvider>().clearSelection();
  }

  Future<void> _leave() async {
    final m = widget.membership;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Leave this wedding?'),
        content: Text("You'll no longer see ${m.title} or its chats. The couple can invite you again."),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: TextButton.styleFrom(foregroundColor: Colors.red),
            child: const Text('Leave'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    final config = context.read<WeddingConfigProvider>();
    try {
      await context.read<AccountProvider>().leave(m);
      config.unloadMemberWedding();
    } on MembersException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  void _push(Widget Function(BuildContext) builder) =>
      Navigator.of(context).push(MaterialPageRoute(builder: builder));

  @override
  Widget build(BuildContext context) {
    final m = widget.membership;
    final configProvider = context.watch<WeddingConfigProvider>();
    final config = configProvider.config;
    final title = config != null && config.brideName.isNotEmpty ? config.coupleName : m.title;

    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F1),
      appBar: AppBar(
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
        leading: IconButton(
          tooltip: 'Switch wedding',
          icon: const Icon(Icons.swap_horiz),
          onPressed: _switch,
        ),
        title: Text(title, style: GoogleFonts.playfairDisplay(color: Colors.white, fontWeight: FontWeight.bold)),
        actions: [
          if (!m.isOwner)
            IconButton(tooltip: 'Leave this wedding', icon: const Icon(Icons.exit_to_app), onPressed: _leave),
          const AccountMenuButton(),
        ],
      ),
      body: SafeArea(
        child: Builder(builder: (context) {
          if (configProvider.isLoading || (config == null && configProvider.state == WeddingLoadState.idle)) {
            return const Center(child: CircularProgressIndicator());
          }
          if (configProvider.notFound || configProvider.hasError) {
            return Center(
              child: Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text(configProvider.errorMessage ?? 'This wedding is no longer available.', textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  TextButton(onPressed: _load, child: const Text('Try again')),
                ]),
              ),
            );
          }
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(children: [
                RoleChip(role: m.role),
                const SizedBox(width: 8),
                Text(m.role.youAre, style: GoogleFonts.merriweather(color: Colors.grey[700])),
              ]),
              const SizedBox(height: 16),
              _HubTile(
                icon: Icons.favorite,
                title: 'The wedding',
                subtitle: 'Schedule, story, travel and more',
                onTap: () => _push((_) => AdminProvider(isAdmin: false, child: WeddingHomePage(config: config!))),
              ),
              if (m.role.hasChats)
                _HubTile(
                  icon: Icons.chat_bubble_outline,
                  title: 'Chats',
                  subtitle: switch (m.role) {
                    WeddingRole.couple => 'Wedding party group and vendor threads',
                    WeddingRole.weddingParty => 'Group chat with the couple and wedding party',
                    WeddingRole.vendor => 'Your thread with the couple',
                    WeddingRole.guest => '',
                  },
                  onTap: () => _push((_) => ChatListScreen(membership: m)),
                ),
              if (m.role.canManagePeople)
                _HubTile(
                  icon: Icons.people_outline,
                  title: 'People',
                  subtitle: 'Invite the wedding party, guests and vendors',
                  onTap: () => _push((_) => PeopleScreen(membership: m)),
                ),
              if (m.role.canEditWedding)
                _HubTile(
                  icon: Icons.edit,
                  title: 'Edit wedding',
                  subtitle: m.isOwner
                      ? 'Build your site and app'
                      : "You're a creator: edit the site, app and guest list",
                  onTap: () => _push((_) => BuilderShell(config: config!)),
                ),
            ],
          );
        }),
      ),
    );
  }
}

class _HubTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final VoidCallback onTap;
  const _HubTile({required this.icon, required this.title, required this.subtitle, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        leading: Icon(icon, color: Colors.black87),
        title: Text(title, style: GoogleFonts.merriweather(fontWeight: FontWeight.w600)),
        subtitle: Text(subtitle),
        trailing: const Icon(Icons.chevron_right),
        onTap: onTap,
      ),
    );
  }
}
