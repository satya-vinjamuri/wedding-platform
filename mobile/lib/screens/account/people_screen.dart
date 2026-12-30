import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_role.dart';
import '../../providers/account_provider.dart';
import '../../services/members_service.dart';
import 'wedding_switcher_screen.dart' show RoleChip;

/// The couple's list of people in their wedding: who's joined in which role,
/// invitations not yet used, and inviting someone new.
class PeopleScreen extends StatefulWidget {
  final WeddingMembership membership;
  final MembersService? service;
  const PeopleScreen({super.key, required this.membership, this.service});

  @override
  State<PeopleScreen> createState() => _PeopleScreenState();
}

class _PeopleScreenState extends State<PeopleScreen> {
  late final MembersService _service = widget.service ?? MembersService();
  WeddingPeople? _people;
  String? _error;
  bool _loading = true;

  String get _weddingId => widget.membership.weddingId;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final people = await _service.people(_weddingId);
      if (mounted) setState(() => _people = people);
    } on MembersException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _run(Future<void> Function() action, {String? done}) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await action();
      if (done != null) messenger.showSnackBar(SnackBar(content: Text(done)));
      await _load();
    } on MembersException catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(e.message)));
    }
  }

  Future<void> _invite() async {
    final invite = await showDialog<WeddingInvite>(
      context: context,
      builder: (_) => _InviteDialog(
        service: _service,
        weddingId: _weddingId,
        canInviteCouple: widget.membership.isOwner,
      ),
    );
    if (invite == null || !mounted) return;
    await _load();
    if (mounted) _showCode(invite);
  }

  void _showCode(WeddingInvite invite) {
    final message = invite.shareMessage(widget.membership.title);
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(invite.name.isNotEmpty ? 'Invitation for ${invite.name}' : 'Invitation'),
        content: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          SelectableText(invite.displayCode,
              style: GoogleFonts.robotoMono(fontSize: 28, fontWeight: FontWeight.bold, letterSpacing: 2)),
          const SizedBox(height: 8),
          Text('As ${invite.role.label.toLowerCase()}. Works once, for 30 days.'),
          const SizedBox(height: 12),
          Text(message, style: TextStyle(color: Colors.grey[700], fontSize: 13)),
        ]),
        actions: [
          TextButton(
            onPressed: () {
              Clipboard.setData(ClipboardData(text: message));
              Navigator.pop(ctx);
              ScaffoldMessenger.of(context)
                  .showSnackBar(const SnackBar(content: Text('Copied. Paste it into a text or email.')));
            },
            child: const Text('Copy message'),
          ),
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Done')),
        ],
      ),
    );
  }

  Future<void> _changeRole(WeddingMember member) async {
    final ownerOnly = !widget.membership.isOwner;
    final role = await showDialog<WeddingRole>(
      context: context,
      builder: (ctx) => SimpleDialog(
        title: Text('${member.displayName}\'s role'),
        children: WeddingRole.values
            .where((r) => !(ownerOnly && r == WeddingRole.couple))
            .map((r) => SimpleDialogOption(
                  onPressed: () => Navigator.pop(ctx, r),
                  child: Row(children: [
                    Icon(r == member.role ? Icons.radio_button_checked : Icons.radio_button_off, size: 20),
                    const SizedBox(width: 12),
                    Text(r.label),
                  ]),
                ))
            .toList(),
      ),
    );
    if (role == null || role == member.role) return;
    await _run(() => _service.changeRole(_weddingId, member.uid, role, vendorCategory: member.vendorCategory),
        done: '${member.displayName} is now ${role.label.toLowerCase()}.');
  }

  Future<void> _remove(WeddingMember member) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Remove ${member.displayName}?'),
        content: const Text("They'll lose access to this wedding and its chats at once. "
            'Messages they already sent stay in the chat.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: TextButton.styleFrom(foregroundColor: Colors.red),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (ok == true) await _run(() => _service.remove(_weddingId, member.uid), done: '${member.displayName} removed.');
  }

  @override
  Widget build(BuildContext context) {
    final me = context.read<AccountProvider>().uid;
    final people = _people;

    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F1),
      appBar: AppBar(
        backgroundColor: Colors.black,
        iconTheme: const IconThemeData(color: Colors.white),
        title: Text('People', style: GoogleFonts.playfairDisplay(color: Colors.white, fontWeight: FontWeight.bold)),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _invite,
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        icon: const Icon(Icons.person_add),
        label: const Text('Invite'),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
          children: [
            if (_loading && people == null) const Center(child: Padding(padding: EdgeInsets.all(32), child: CircularProgressIndicator())),
            if (_error != null) Card(color: Colors.red[50], child: ListTile(title: Text(_error!))),
            if (people != null) ...[
              for (final role in WeddingRole.values) ...[
                if (people.members.any((p) => p.role == role)) ...[
                  _Heading('${role.label} (${people.members.where((p) => p.role == role).length})'),
                  ...people.members.where((p) => p.role == role).map((p) => Card(
                        child: ListTile(
                          title: Text(p.displayName.isEmpty ? 'Unnamed' : p.displayName),
                          subtitle: Text([
                            if (p.vendorCategory.isNotEmpty) p.vendorCategory,
                            if (p.isOwner) 'Made this wedding',
                            if (p.uid == me && !p.isOwner) 'You',
                            if (p.email.isNotEmpty) p.email,
                          ].join(' · ')),
                          trailing: p.isOwner || p.uid == me
                              ? null
                              : PopupMenuButton<String>(
                                  onSelected: (v) => v == 'role' ? _changeRole(p) : _remove(p),
                                  itemBuilder: (_) => const [
                                    PopupMenuItem(value: 'role', child: Text('Change role')),
                                    PopupMenuItem(value: 'remove', child: Text('Remove', style: TextStyle(color: Colors.red))),
                                  ],
                                ),
                        ),
                      )),
                ],
              ],
              if (people.invites.isNotEmpty) ...[
                const _Heading('Invited, not joined yet'),
                ...people.invites.map((i) => Card(
                      child: ListTile(
                        title: Text(i.name.isNotEmpty ? i.name : i.displayCode),
                        subtitle: Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                          RoleChip(role: i.role),
                          Text(i.displayCode, style: GoogleFonts.robotoMono()),
                        ]),
                        onTap: () => _showCode(i),
                        trailing: IconButton(
                          tooltip: 'Cancel invitation',
                          icon: const Icon(Icons.close),
                          onPressed: () => _run(() => _service.revokeInvite(_weddingId, i.code), done: 'Invitation cancelled.'),
                        ),
                      ),
                    )),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

class _Heading extends StatelessWidget {
  final String text;
  const _Heading(this.text);

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.fromLTRB(4, 16, 4, 6),
        child: Text(text, style: GoogleFonts.merriweather(fontWeight: FontWeight.w700, color: Colors.grey[800])),
      );
}

class _InviteDialog extends StatefulWidget {
  final MembersService service;
  final String weddingId;
  final bool canInviteCouple;
  const _InviteDialog({required this.service, required this.weddingId, required this.canInviteCouple});

  @override
  State<_InviteDialog> createState() => _InviteDialogState();
}

class _InviteDialogState extends State<_InviteDialog> {
  final _name = TextEditingController();
  final _category = TextEditingController();
  WeddingRole _role = WeddingRole.weddingParty;
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _category.dispose();
    super.dispose();
  }

  Future<void> _create() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final invite = await widget.service.invite(widget.weddingId,
          role: _role, name: _name.text.trim(), vendorCategory: _category.text.trim());
      if (mounted) Navigator.pop(context, invite);
    } on MembersException catch (e) {
      if (mounted) setState(() { _saving = false; _error = e.message; });
    }
  }

  @override
  Widget build(BuildContext context) {
    final roles = WeddingRole.values.where((r) => widget.canInviteCouple || r != WeddingRole.couple);
    return AlertDialog(
      title: const Text('Invite someone'),
      content: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
          TextField(
            controller: _name,
            textCapitalization: TextCapitalization.words,
            decoration: const InputDecoration(labelText: 'Their name (for you)', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 12),
          const Text('As'),
          RadioGroup<WeddingRole>(
            groupValue: _role,
            onChanged: (v) => setState(() => _role = v ?? _role),
            child: Column(
              children: roles
                  .map((r) => RadioListTile<WeddingRole>(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        value: r,
                        title: Text(r.label),
                        subtitle: Text(switch (r) {
                          WeddingRole.couple => 'Creator/admin, e.g. your partner: edits the wedding, manages people, sees every chat',
                          WeddingRole.weddingParty => 'In the group chat with you',
                          WeddingRole.guest => 'Sees the wedding; no chats yet',
                          WeddingRole.vendor => 'Their own thread with you; not the group chat',
                        }),
                      ))
                  .toList(),
            ),
          ),
          if (_role == WeddingRole.vendor)
            TextField(
              controller: _category,
              textCapitalization: TextCapitalization.sentences,
              decoration: const InputDecoration(
                labelText: 'What they do (e.g. Photographer)',
                border: OutlineInputBorder(),
              ),
            ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(color: Colors.red)),
          ],
        ]),
      ),
      actions: [
        TextButton(onPressed: _saving ? null : () => Navigator.pop(context), child: const Text('Cancel')),
        TextButton(onPressed: _saving ? null : _create, child: Text(_saving ? 'Creating…' : 'Get code')),
      ],
    );
  }
}
