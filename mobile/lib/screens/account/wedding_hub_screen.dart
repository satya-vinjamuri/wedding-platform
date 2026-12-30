import 'package:flutter/material.dart';
import '../../theme/brand.dart';
import 'package:provider/provider.dart';

import '../../common/layout/wedding_shell.dart';
import '../../models/wedding_role.dart';
import '../../providers/account_provider.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/members_service.dart';
import 'account_menu.dart';

/// One wedding, as the signed-in person's role there allows: everyone can
/// view it; the couple and wedding party have chats; the couple manage
/// people; the couple and their creators can edit it. Loads the wedding,
/// then shows it in tabs (WeddingShell).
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
            style: TextButton.styleFrom(foregroundColor: Brand.danger),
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

  @override
  Widget build(BuildContext context) {
    final m = widget.membership;
    final configProvider = context.watch<WeddingConfigProvider>();
    final config = configProvider.config;
    final ready = configProvider.isMemberSession && configProvider.isLoaded && config != null && configProvider.weddingId == m.weddingId;

    // Loaded: the wedding itself, in tabs. Until then, a plain screen that
    // can still go back to their weddings.
    if (ready) {
      return WeddingShell(
        membership: m,
        signedIn: true,
        onExit: _switch,
        exitLabel: 'Your weddings',
        onLeave: m.isOwner ? null : _leave,
      );
    }
    final failed = configProvider.notFound || configProvider.hasError;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(tooltip: 'Your weddings', icon: const Icon(Icons.arrow_back), onPressed: _switch),
        title: Text(m.title),
        actions: const [AccountMenuButton()],
      ),
      body: Center(
        child: !failed
            ? const CircularProgressIndicator()
            : Padding(
                padding: const EdgeInsets.all(24),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  Text(configProvider.errorMessage ?? 'This wedding is no longer available.', textAlign: TextAlign.center),
                  const SizedBox(height: 12),
                  TextButton(onPressed: _load, child: const Text('Try again')),
                  TextButton(onPressed: _switch, child: const Text('Back to your weddings')),
                ]),
              ),
      ),
    );
  }
}
