import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_config.dart';
import '../../models/wedding_notification.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

class _NotificationDraft {
  final String id;
  final TextEditingController title;
  final TextEditingController message;
  WeddingNotificationType type;
  final String date;

  _NotificationDraft({
    required this.id,
    required this.title,
    required this.message,
    required this.type,
    required this.date,
  });

  factory _NotificationDraft.fromItem(WeddingNotification n) => _NotificationDraft(
        id: n.id,
        title: TextEditingController(text: n.title),
        message: TextEditingController(text: n.message),
        type: n.type,
        date: n.date,
      );

  factory _NotificationDraft.empty() {
    final n = WeddingNotification.empty();
    return _NotificationDraft(
      id: n.id,
      title: TextEditingController(),
      message: TextEditingController(),
      type: n.type,
      date: n.date,
    );
  }
}

/// Mirrors the web designer's `Notifications.tsx` step: which types of
/// updates guests get notified about, plus queued/sent notification
/// entries. Note: this only manages the Firestore data — actually
/// delivering push notifications is Phase 5.3 and isn't wired up yet.
class NotificationsEditor extends StatefulWidget {
  final WeddingConfig config;
  const NotificationsEditor({super.key, required this.config});

  @override
  State<NotificationsEditor> createState() => _NotificationsEditorState();
}

class _NotificationsEditorState extends State<NotificationsEditor> {
  late bool _enableRSVPNotification;
  late bool _enableEventNotification;
  late bool _enablePlannerUpdates;
  late List<_NotificationDraft> _items;
  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _enableRSVPNotification = widget.config.enableRSVPNotification;
    _enableEventNotification = widget.config.enableEventNotification;
    _enablePlannerUpdates = widget.config.enablePlannerUpdates;
    _items = widget.config.notifications.map(_NotificationDraft.fromItem).toList();
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    final updated = widget.config.copyWith(
      enableRSVPNotification: _enableRSVPNotification,
      enableEventNotification: _enableEventNotification,
      enablePlannerUpdates: _enablePlannerUpdates,
      notifications: _items
          .map((d) => WeddingNotification(
                id: d.id,
                title: d.title.text.trim(),
                message: d.message.text.trim(),
                date: d.date,
                type: d.type,
              ))
          .where((n) => n.title.isNotEmpty || n.message.isNotEmpty)
          .toList(),
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Notifications',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader('Guest notification types'),
          ToggleRow(
            label: 'RSVP reminders',
            value: _enableRSVPNotification,
            onChanged: (v) => setState(() => _enableRSVPNotification = v),
          ),
          ToggleRow(
            label: 'Event reminders',
            value: _enableEventNotification,
            onChanged: (v) => setState(() => _enableEventNotification = v),
          ),
          ToggleRow(
            label: 'Planner / couple updates',
            value: _enablePlannerUpdates,
            onChanged: (v) => setState(() => _enablePlannerUpdates = v),
          ),
          const SectionHeader('Queued notifications'),
          for (var i = 0; i < _items.length; i++)
            RemovableCard(
              onRemove: () => setState(() => _items.removeAt(i)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  LabeledField(label: 'Title', controller: _items[i].title),
                  LabeledField(label: 'Message', controller: _items[i].message, maxLines: 2),
                  DropdownButtonFormField<WeddingNotificationType>(
                    value: _items[i].type,
                    decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Type'),
                    items: WeddingNotificationType.values
                        .map((t) => DropdownMenuItem(value: t, child: Text(t.label)))
                        .toList(),
                    onChanged: (v) => setState(() => _items[i].type = v ?? _items[i].type),
                  ),
                ],
              ),
            ),
          AddButton(
            label: 'Add notification',
            onPressed: () => setState(() => _items.add(_NotificationDraft.empty())),
          ),
        ],
      ),
    );
  }
}
