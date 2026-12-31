import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:uuid/uuid.dart';

import '../../models/wedding_event.dart';
import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

class _EventDraft {
  final String id;
  final TextEditingController name;
  final TextEditingController date;
  final TextEditingController startTime;
  final TextEditingController endTime;
  final TextEditingController location;
  final TextEditingController dressCode;

  /// The place picked on the website, and the location text it was saved with.
  final Map<String, dynamic>? place;
  final String placeLocation;

  _EventDraft({
    required this.id,
    required this.name,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.location,
    required this.dressCode,
    this.place,
    this.placeLocation = '',
  });

  factory _EventDraft.fromEvent(WeddingEvent e) => _EventDraft(
        id: e.id,
        name: TextEditingController(text: e.name),
        date: TextEditingController(text: e.date),
        startTime: TextEditingController(text: e.startTime),
        endTime: TextEditingController(text: e.endTime),
        location: TextEditingController(text: e.location),
        dressCode: TextEditingController(text: e.dressCode),
        place: e.place,
        placeLocation: e.location,
      );

  factory _EventDraft.empty() => _EventDraft(
        id: const Uuid().v4(),
        name: TextEditingController(),
        date: TextEditingController(),
        startTime: TextEditingController(),
        endTime: TextEditingController(),
        location: TextEditingController(),
        dressCode: TextEditingController(),
      );

  WeddingEvent toEvent() => WeddingEvent(
        id: id,
        name: name.text.trim(),
        date: date.text.trim(),
        startTime: startTime.text.trim(),
        endTime: endTime.text.trim(),
        location: location.text.trim(),
        dressCode: dressCode.text.trim(),
        // Kept unless the location was edited here.
        place: location.text.trim() == placeLocation ? place : null,
      );
}

/// Mirrors the itinerary editing available on web: three event lists —
/// shared wedding events, and separate bride/groom-only events (e.g.
/// a bridal shower or bachelor party).
class ItineraryEditor extends StatefulWidget {
  final WeddingConfig config;
  const ItineraryEditor({super.key, required this.config});

  @override
  State<ItineraryEditor> createState() => _ItineraryEditorState();
}

class _ItineraryEditorState extends State<ItineraryEditor> {
  late bool _enabled;
  late List<_EventDraft> _wedding;
  late List<_EventDraft> _bride;
  late List<_EventDraft> _groom;
  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableItinerary;
    _wedding = widget.config.weddingEvents.map(_EventDraft.fromEvent).toList();
    _bride = widget.config.brideEvents.map(_EventDraft.fromEvent).toList();
    _groom = widget.config.groomEvents.map(_EventDraft.fromEvent).toList();
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    final updated = widget.config.copyWith(
      enableItinerary: _enabled,
      weddingEvents: _wedding.map((d) => d.toEvent()).toList(),
      brideEvents: _bride.map((d) => d.toEvent()).toList(),
      groomEvents: _groom.map((d) => d.toEvent()).toList(),
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  Widget _eventCard(_EventDraft d, VoidCallback onRemove) {
    return RemovableCard(
      onRemove: onRemove,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LabeledField(label: 'Event name', controller: d.name),
          LabeledField(label: 'Date (e.g. 2026-11-15)', controller: d.date),
          Row(
            children: [
              Expanded(child: LabeledField(label: 'Start time', controller: d.startTime)),
              const SizedBox(width: 8),
              Expanded(child: LabeledField(label: 'End time', controller: d.endTime)),
            ],
          ),
          LabeledField(label: 'Location', controller: d.location),
          LabeledField(label: 'Dress code', controller: d.dressCode),
        ],
      ),
    );
  }

  Widget _section(String heading, List<_EventDraft> events) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(heading),
        for (var i = 0; i < events.length; i++)
          _eventCard(events[i], () => setState(() => events.removeAt(i))),
        AddButton(label: 'Add $heading event', onPressed: () => setState(() => events.add(_EventDraft.empty()))),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Itinerary',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: 'Show itinerary section',
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          _section('Wedding', _wedding),
          _section("Bride's", _bride),
          _section("Groom's", _groom),
        ],
      ),
    );
  }
}
