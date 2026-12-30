import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/travel_places.dart';
import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

/// Mirrors the web designer's `Travel.tsx` step: free-text lists of hotel
/// and venue details, saved as `hotelDetails[]` / `venueDetails[]`.
class TravelEditor extends StatefulWidget {
  final WeddingConfig config;
  const TravelEditor({super.key, required this.config});

  @override
  State<TravelEditor> createState() => _TravelEditorState();
}

class _TravelEditorState extends State<TravelEditor> {
  late bool _enabled;
  late List<TextEditingController> _hotelControllers;
  late List<TextEditingController> _venueControllers;
  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableTravel;
    _hotelControllers = widget.config.hotelDetails.map((h) => TextEditingController(text: h)).toList();
    _venueControllers = widget.config.venueDetails.map((v) => TextEditingController(text: v)).toList();
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    List<String> texts(List<TextEditingController> cs) => cs.map((c) => c.text.trim()).where((s) => s.isNotEmpty).toList();
    final hotels = texts(_hotelControllers);
    final venues = texts(_venueControllers);
    final updated = widget.config.copyWith(
      enableTravel: _enabled,
      hotelDetails: hotels,
      venueDetails: venues,
      // Keep each picked place with its entry (matched by name), so places
      // follow reordering and removals and drop when an entry is renamed.
      hotelPlaces: alignTravelPlaces(hotels, widget.config.hotelPlaces),
      venuePlaces: alignTravelPlaces(venues, widget.config.venuePlaces),
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  Widget _listEditor(String heading, List<TextEditingController> controllers, VoidCallback onAdd) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(heading),
        for (var i = 0; i < controllers.length; i++)
          RemovableCard(
            onRemove: () => setState(() => controllers.removeAt(i)),
            child: LabeledField(label: 'Detail', controller: controllers[i], maxLines: 2),
          ),
        AddButton(label: 'Add $heading detail', onPressed: onAdd),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Travel',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: 'Show travel & accommodation info',
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          _listEditor('Hotel', _hotelControllers, () => setState(() => _hotelControllers.add(TextEditingController()))),
          _listEditor('Venue', _venueControllers, () => setState(() => _venueControllers.add(TextEditingController()))),
        ],
      ),
    );
  }
}
