import 'package:flutter/material.dart';
import '../../theme/brand.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_role.dart';
import '../../providers/account_provider.dart';
import '../../services/members_service.dart';
import '../find_wedding_screen.dart';
import 'account_menu.dart';

/// Where a signed-in person lands: every wedding they belong to, with their
/// role in each. Picking one opens it; chats and permissions follow it.
class WeddingSwitcherScreen extends StatelessWidget {
  const WeddingSwitcherScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final account = context.watch<AccountProvider>();
    return Scaffold(
      appBar: AppBar(
        title: Text('Your weddings'),
        actions: const [AccountMenuButton()],
      ),
      body: RefreshIndicator(
        onRefresh: account.refresh,
        child: WeddingSwitcherList(
          weddings: account.weddings,
          loading: account.loading,
          error: account.error,
          showStartOwn: !account.hasOwnWedding,
          onOpen: account.select,
          onStartOwn: account.startOwnWedding,
          onJoin: () => showDialog<void>(context: context, builder: (_) => const JoinWeddingDialog()),
          onFind: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const FindWeddingScreen())),
        ),
      ),
    );
  }
}

/// The switcher's list, apart from where its data comes from.
class WeddingSwitcherList extends StatelessWidget {
  final List<WeddingMembership> weddings;
  final bool loading;
  final String? error;
  final bool showStartOwn;
  final ValueChanged<WeddingMembership> onOpen;
  final VoidCallback onStartOwn;
  final VoidCallback onJoin;

  /// Look at a wedding by its code, as a guest would, without joining it.
  final VoidCallback? onFind;

  const WeddingSwitcherList({
    super.key,
    required this.weddings,
    required this.onOpen,
    required this.onStartOwn,
    required this.onJoin,
    this.onFind,
    this.loading = false,
    this.error,
    this.showStartOwn = false,
  });

  @override
  Widget build(BuildContext context) {
    return ListView(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(16),
      children: [
        if (loading && weddings.isEmpty)
          const Padding(
            padding: EdgeInsets.all(32),
            child: Center(child: CircularProgressIndicator()),
          ),
        if (error != null)
          Card(
            color: Brand.roseSoft,
            child: ListTile(leading: const Icon(Icons.error_outline, color: Brand.danger), title: Text(error!)),
          ),
        if (!loading && weddings.isEmpty && error == null)
          Padding(
            padding: const EdgeInsets.symmetric(vertical: 24),
            child: Text(
              "You're not in any weddings yet. If a couple sent you an invitation code, "
              'join with it below.',
              textAlign: TextAlign.center,
              style: TextStyle(color: Brand.mutedInk),
            ),
          ),
        ...weddings.map((w) => _WeddingCard(wedding: w, onTap: () => onOpen(w))),
        const SizedBox(height: 16),
        ElevatedButton.icon(
          onPressed: onJoin,
          icon: const Icon(Icons.vpn_key),
          label: const Text('Join a wedding'),
          style: ElevatedButton.styleFrom(
            minimumSize: const Size.fromHeight(48),
          ),
        ),
        if (onFind != null) ...[
          const SizedBox(height: 8),
          OutlinedButton.icon(
            key: const ValueKey('switcher-find'),
            onPressed: onFind,
            icon: const Icon(Icons.search),
            label: const Text('Look up a wedding by its code'),
            style: OutlinedButton.styleFrom(foregroundColor: Brand.ink, minimumSize: const Size.fromHeight(48)),
          ),
        ],
        if (showStartOwn) ...[
          const SizedBox(height: 8),
          OutlinedButton.icon(
            onPressed: onStartOwn,
            icon: const Icon(Icons.favorite_border),
            label: const Text('Plan our own wedding'),
            style: OutlinedButton.styleFrom(
              foregroundColor: Brand.ink,
              minimumSize: const Size.fromHeight(48),
            ),
          ),
        ],
      ],
    );
  }
}

class _WeddingCard extends StatelessWidget {
  final WeddingMembership wedding;
  final VoidCallback onTap;
  const _WeddingCard({required this.wedding, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final date = wedding.date;
    final when = date == null
        ? ''
        : '${const ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][date.month - 1]} '
            '${date.day}, ${date.year}';
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        title: Text(wedding.title,
            style: Brand.serif(fontSize: 18, fontWeight: FontWeight.w600)),
        subtitle: Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Wrap(
            spacing: 8,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              RoleChip(role: wedding.role),
              if (when.isNotEmpty) Text(when, style: TextStyle(color: Brand.mutedInk)),
            ],
          ),
        ),
        trailing: const Icon(Icons.chevron_right),
        onTap: onTap,
      ),
    );
  }
}

class RoleChip extends StatelessWidget {
  final WeddingRole role;
  const RoleChip({super.key, required this.role});

  static const _colors = {
    WeddingRole.couple: Color(0xFFF3D9E0),
    WeddingRole.weddingParty: Color(0xFFDCE8F5),
    WeddingRole.guest: Color(0xFFE6E6E6),
    WeddingRole.vendor: Color(0xFFF5EBD6),
  };

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(color: _colors[role], borderRadius: BorderRadius.circular(10)),
      child: Text(role.label, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Brand.ink)),
    );
  }
}

/// Enter a code from a couple: an invitation code (joins with the role it was
/// made for) or their wedding code from the website (joins as a guest). The
/// backend reads both (backend/lib/codes.js); nothing is checked here.
class JoinWeddingDialog extends StatefulWidget {
  const JoinWeddingDialog({super.key});

  @override
  State<JoinWeddingDialog> createState() => _JoinWeddingDialogState();
}

class _JoinWeddingDialogState extends State<JoinWeddingDialog> {
  final _code = TextEditingController();
  bool _joining = false;
  String? _error;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _join() async {
    setState(() {
      _joining = true;
      _error = null;
    });
    final navigator = Navigator.of(context);
    try {
      await context.read<AccountProvider>().join(_code.text);
      navigator.pop();
    } on MembersException catch (e) {
      if (mounted) setState(() { _joining = false; _error = e.message; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Join a wedding'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Enter the invitation code or wedding code the couple sent you.'),
          const SizedBox(height: 12),
          TextField(
            controller: _code,
            autofocus: true,
            enabled: !_joining,
            autocorrect: false,
            decoration: const InputDecoration(
              labelText: 'Invitation or wedding code',
              hintText: 'ABCD-EFGH or priya-and-arjun',
              border: OutlineInputBorder(),
            ),
            onSubmitted: (_) => _join(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(color: Brand.danger)),
          ],
        ],
      ),
      actions: [
        TextButton(onPressed: _joining ? null : () => Navigator.of(context).pop(), child: const Text('Cancel')),
        TextButton(onPressed: _joining ? null : _join, child: Text(_joining ? 'Joining…' : 'Join')),
      ],
    );
  }
}
