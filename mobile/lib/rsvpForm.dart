import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'common/layout/layout.dart';
import 'providers/wedding_config_provider.dart';
import 'services/rsvp_service.dart';
import 'theme/wedding_theme.dart';

const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/// "June 1, 2027" from "2027-06-01"; anything else as written.
String rsvpDate(String iso) {
  final m = RegExp(r'^(\d{4})-(\d{2})-(\d{2})').firstMatch(iso.trim());
  if (m == null) return iso.trim();
  final month = int.parse(m.group(2)!);
  if (month < 1 || month > 12) return iso.trim();
  return '${_months[month - 1]} ${int.parse(m.group(3)!)}, ${m.group(1)}';
}

enum _Step { search, pick, reply, done }

/// RSVP, the same way as on the couple's website: find your invitation by
/// your name, reply yes or no for each event you're invited to, and say how
/// many of you are coming.
class RSVPFormScreen extends StatefulWidget {
  final RsvpService? service;
  const RSVPFormScreen({super.key, this.service});

  @override
  State<RSVPFormScreen> createState() => _RSVPFormScreenState();
}

class _RSVPFormScreenState extends State<RSVPFormScreen> {
  late final RsvpService _service = widget.service ?? RsvpService();
  final _name = TextEditingController();

  _Step _step = _Step.search;
  bool _busy = false;
  String? _error;
  List<InvitationMatch> _matches = const [];
  Invitation? _invitation;
  Map<String, String> _replies = {};
  int _coming = 1;
  bool _sms = false;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  String? get _weddingId => context.read<WeddingConfigProvider>().weddingId;

  Future<void> _run(Future<void> Function(String weddingId) action) async {
    final id = _weddingId;
    if (id == null) {
      setState(() => _error = "This wedding isn't taking RSVPs in the app yet.");
      return;
    }
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action(id);
    } on RsvpException catch (e) {
      if (mounted) setState(() => _error = e.message);
    }
    if (mounted) setState(() => _busy = false);
  }

  void _find() {
    final name = _name.text.trim();
    if (!name.contains(' ')) {
      setState(() => _error = 'Enter your first and last name.');
      return;
    }
    _run((id) async {
      final matches = await _service.find(id, name);
      if (matches.length == 1) {
        _show(await _service.invitation(id, matches.first.id));
      } else {
        setState(() {
          _matches = matches;
          _step = _Step.pick;
        });
      }
    });
  }

  void _open(InvitationMatch match) => _run((id) async => _show(await _service.invitation(id, match.id)));

  void _show(Invitation inv, {bool done = false}) {
    setState(() {
      _invitation = inv;
      _replies = {for (final e in inv.events) if (e.response != null) e.id: e.response!};
      _coming = inv.guestsAttending.clamp(1, inv.seats);
      _sms = inv.smsOptIn;
      _step = done || (inv.replied && inv.locked) ? _Step.done : _Step.reply;
    });
  }

  void _submit() {
    final inv = _invitation!;
    _run((id) async {
      final anyYes = _replies.values.contains('yes');
      final saved = await _service.submit(
        id,
        guestId: inv.id,
        replies: _replies,
        guestsAttending: anyYes ? _coming : 0,
        smsOptIn: _sms,
      );
      _show(saved, done: true);
    });
  }

  void _startOver() => setState(() {
        _step = _Step.search;
        _invitation = null;
        _matches = const [];
        _error = null;
      });

  @override
  Widget build(BuildContext context) {
    final config = context.watch<WeddingConfigProvider>().config;
    final style = SiteStyle.of(context);
    final deadline = _invitation?.deadline.isNotEmpty == true ? _invitation!.deadline : (config?.rsvpDeadline ?? '');

    final content = switch (_step) {
      _Step.search => _searchView(style),
      _Step.pick => _pickView(style),
      _Step.reply => _replyView(style),
      _Step.done => _doneView(style),
    };

    return Scaffold(
      appBar: AppBar(
        title: const Text('RSVP'),
        // Inside an RSVP: back steps out of it, to the search.
        leading: _step == _Step.search
            ? null
            : IconButton(tooltip: 'Back', icon: const Icon(Icons.arrow_back), onPressed: _startOver),
      ),
      body: Layout(
        title: 'RSVP',
        body: SafeArea(
          bottom: false,
          child: ListView(
            padding: const EdgeInsets.fromLTRB(24, 24, 24, 32),
            children: [
              Text('RSVP', style: style.eyebrow(), textAlign: TextAlign.center),
              const SizedBox(height: 10),
              Text(
                config != null && config.brideName.trim().isNotEmpty ? 'Celebrate with ${config.coupleName}' : 'Will you join us?',
                textAlign: TextAlign.center,
                style: style.display(fontSize: 30, height: 1.15),
              ),
              if (deadline.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text('Please reply by ${rsvpDate(deadline)}', textAlign: TextAlign.center, style: TextStyle(color: style.soft)),
              ],
              const SizedBox(height: 28),
              if (_busy) const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())) else content,
              if (_error != null) ...[
                const SizedBox(height: 16),
                Text(_error!, key: const ValueKey('rsvp-error'), textAlign: TextAlign.center, style: const TextStyle(color: Colors.redAccent, fontSize: 15)),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _card(SiteStyle style, Widget child) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(color: style.card, borderRadius: BorderRadius.circular(16), border: Border.all(color: style.line)),
        child: child,
      );

  Widget _searchView(SiteStyle style) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Find your invitation', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: style.ink)),
          const SizedBox(height: 6),
          Text('Use the name on your invitation. Anyone on it can reply for everyone.', style: TextStyle(color: style.soft)),
          const SizedBox(height: 16),
          TextField(
            key: const ValueKey('rsvp-name'),
            controller: _name,
            textCapitalization: TextCapitalization.words,
            textInputAction: TextInputAction.search,
            autocorrect: false,
            onSubmitted: (_) => _find(),
            decoration: const InputDecoration(labelText: 'First and last name', border: OutlineInputBorder()),
          ),
          const SizedBox(height: 16),
          ElevatedButton(key: const ValueKey('rsvp-find'), onPressed: _find, child: const Text('Find my invitation')),
        ],
      );

  Widget _pickView(SiteStyle style) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('Which one is yours?', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: style.ink)),
          const SizedBox(height: 12),
          for (final m in _matches)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: InkWell(
                borderRadius: BorderRadius.circular(16),
                onTap: () => _open(m),
                child: _card(
                  style,
                  Row(children: [
                    Expanded(child: Text(m.label, style: TextStyle(fontSize: 16, color: style.ink))),
                    Icon(Icons.chevron_right, color: style.soft),
                  ]),
                ),
              ),
            ),
          TextButton(onPressed: _startOver, child: const Text('Search again')),
        ],
      );

  Widget _replyView(SiteStyle style) {
    final inv = _invitation!;
    final allAnswered = inv.events.every((e) => _replies[e.id] != null);
    final anyYes = _replies.values.contains('yes');
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(inv.name.isNotEmpty ? inv.name : inv.people.join(' & '), style: style.display(fontSize: 24)),
        if (inv.people.length > 1) ...[
          const SizedBox(height: 4),
          Text(inv.people.join(', '), style: TextStyle(color: style.soft)),
        ],
        const SizedBox(height: 16),
        if (inv.locked)
          _card(style, Text('RSVPs are closed. Contact the couple to change your reply.', style: TextStyle(color: style.ink))),
        for (final e in inv.events)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _card(
              style,
              Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(e.name, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: style.ink)),
                if ([rsvpDate(e.date), e.startTime, e.location].any((s) => s.isNotEmpty)) ...[
                  const SizedBox(height: 4),
                  Text([rsvpDate(e.date), e.startTime, e.location].where((s) => s.isNotEmpty).join(' · '), style: TextStyle(color: style.soft)),
                ],
                const SizedBox(height: 10),
                Wrap(spacing: 8, children: [
                  for (final (value, label) in [('yes', 'Joyfully accept'), ('no', 'Regretfully decline')])
                    ChoiceChip(
                      key: ValueKey('rsvp-${e.id}-$value'),
                      label: Text(label),
                      selected: _replies[e.id] == value,
                      onSelected: inv.locked ? null : (_) => setState(() => _replies[e.id] = value),
                    ),
                ]),
              ]),
            ),
          ),
        if (anyYes && inv.seats > 1) ...[
          const SizedBox(height: 4),
          Row(children: [
            Expanded(child: Text('How many of you are coming?', style: TextStyle(color: style.ink))),
            DropdownButton<int>(
              value: _coming,
              onChanged: inv.locked ? null : (v) => setState(() => _coming = v ?? 1),
              items: [for (var n = 1; n <= inv.seats; n++) DropdownMenuItem(value: n, child: Text('$n'))],
            ),
          ]),
        ],
        CheckboxListTile(
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          value: _sms,
          onChanged: inv.locked ? null : (v) => setState(() => _sms = v ?? false),
          title: const Text('Text me wedding reminders'),
        ),
        const SizedBox(height: 8),
        ElevatedButton(
          key: const ValueKey('rsvp-submit'),
          onPressed: inv.locked || !allAnswered ? null : _submit,
          child: Text(inv.replied ? 'Update RSVP' : 'Send RSVP'),
        ),
        if (!allAnswered && !inv.locked) ...[
          const SizedBox(height: 8),
          Text('Reply to every event to send.', textAlign: TextAlign.center, style: TextStyle(color: style.soft)),
        ],
        TextButton(onPressed: _startOver, child: const Text('Not you? Find another invitation')),
      ],
    );
  }

  Widget _doneView(SiteStyle style) {
    final inv = _invitation!;
    final coming = inv.rsvpStatus == 'confirmed';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _card(
          style,
          Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(coming ? "You're on the list!" : 'Thanks for letting us know', key: const ValueKey('rsvp-done'), style: style.display(fontSize: 24)),
            const SizedBox(height: 8),
            Text(
              coming
                  ? '${inv.guestsAttending == 1 ? '1 guest' : '${inv.guestsAttending} guests'} for ${inv.name.isNotEmpty ? inv.name : 'your invitation'}.'
                  : "We'll miss you.",
              style: TextStyle(color: style.soft),
            ),
            const SizedBox(height: 12),
            for (final e in inv.events)
              Padding(
                padding: const EdgeInsets.only(bottom: 4),
                child: Text('${e.name}: ${e.response == 'yes' ? 'attending' : e.response == 'no' ? 'not attending' : 'no reply'}',
                    style: TextStyle(color: style.ink)),
              ),
          ]),
        ),
        const SizedBox(height: 12),
        if (!inv.locked) OutlinedButton(onPressed: () => setState(() => _step = _Step.reply), child: const Text('Change my reply')),
        TextButton(onPressed: _startOver, child: const Text('RSVP for someone else')),
      ],
    );
  }
}
