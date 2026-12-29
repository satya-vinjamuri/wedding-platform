import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

/// Mirrors the web designer's `RSVPAndGallery.tsx` step.
class RSVPGalleryEditor extends StatefulWidget {
  final WeddingConfig config;
  const RSVPGalleryEditor({super.key, required this.config});

  @override
  State<RSVPGalleryEditor> createState() => _RSVPGalleryEditorState();
}

class _RSVPGalleryEditorState extends State<RSVPGalleryEditor> {
  late bool _enableRSVP;
  late bool _enableGallery;
  late final TextEditingController _sheetUrlController;
  late final TextEditingController _deadlineController;
  late final TextEditingController _galleryUrlController;
  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _enableRSVP = widget.config.enableRSVP;
    _enableGallery = widget.config.enableGallery;
    _sheetUrlController = TextEditingController(text: widget.config.rsvpSheetUrl);
    _deadlineController = TextEditingController(text: widget.config.rsvpDeadline);
    _galleryUrlController = TextEditingController(text: widget.config.galleryDriveUrl);
  }

  @override
  void dispose() {
    _sheetUrlController.dispose();
    _deadlineController.dispose();
    _galleryUrlController.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    final updated = widget.config.copyWith(
      enableRSVP: _enableRSVP,
      rsvpSheetUrl: _sheetUrlController.text.trim(),
      rsvpDeadline: _deadlineController.text.trim(),
      enableGallery: _enableGallery,
      galleryDriveUrl: _galleryUrlController.text.trim(),
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'RSVP & Gallery',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader('RSVP'),
          ToggleRow(
            label: 'Enable RSVP',
            value: _enableRSVP,
            onChanged: (v) => setState(() => _enableRSVP = v),
          ),
          LabeledField(label: 'RSVP Google Sheet URL', controller: _sheetUrlController),
          LabeledField(label: 'RSVP deadline (e.g. 2026-10-01)', controller: _deadlineController),
          const SectionHeader('Gallery'),
          ToggleRow(
            label: 'Enable photo gallery',
            value: _enableGallery,
            onChanged: (v) => setState(() => _enableGallery = v),
          ),
          LabeledField(label: 'Google Drive folder URL', controller: _galleryUrlController),
        ],
      ),
    );
  }
}
