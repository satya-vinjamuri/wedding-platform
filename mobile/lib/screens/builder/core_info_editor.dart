import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

/// Mirrors the web designer's `AppInfo.tsx` step: bride/groom names,
/// wedding date/location, and the app's display name.
class CoreInfoEditor extends StatefulWidget {
  final WeddingConfig config;
  const CoreInfoEditor({super.key, required this.config});

  @override
  State<CoreInfoEditor> createState() => _CoreInfoEditorState();
}

class _CoreInfoEditorState extends State<CoreInfoEditor> {
  late final TextEditingController _brideController;
  late final TextEditingController _groomController;
  late final TextEditingController _dateController;
  late final TextEditingController _locationController;
  late final TextEditingController _appNameController;
  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _brideController = TextEditingController(text: widget.config.brideName);
    _groomController = TextEditingController(text: widget.config.groomName);
    _dateController = TextEditingController(text: widget.config.weddingDate);
    _locationController = TextEditingController(text: widget.config.weddingLocation);
    _appNameController = TextEditingController(text: widget.config.appName);
  }

  @override
  void dispose() {
    _brideController.dispose();
    _groomController.dispose();
    _dateController.dispose();
    _locationController.dispose();
    _appNameController.dispose();
    super.dispose();
  }

  Future<void> _pickDate() async {
    final initial = widget.config.weddingDateTime ?? DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: DateTime(DateTime.now().year - 1),
      lastDate: DateTime(DateTime.now().year + 5),
    );
    if (picked != null) {
      // Same YYYY-MM-DD format the web's date input reads and writes.
      final ymd = '${picked.year.toString().padLeft(4, '0')}-'
          '${picked.month.toString().padLeft(2, '0')}-'
          '${picked.day.toString().padLeft(2, '0')}';
      setState(() => _dateController.text = ymd);
    }
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    final updated = widget.config.copyWith(
      brideName: _brideController.text.trim(),
      groomName: _groomController.text.trim(),
      weddingDate: _dateController.text.trim(),
      weddingLocation: _locationController.text.trim(),
      appName: _appNameController.text.trim(),
    );

    await _writer.saveChanges(uid, widget.config, updated);
    // A place picked on the website no longer matches a location changed here.
    if (updated.weddingLocation != widget.config.weddingLocation) {
      await _writer.savePartial(uid, {'weddingLocationPlace': null});
    }
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Core Info',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          LabeledField(label: "Bride's name", controller: _brideController),
          LabeledField(label: "Groom's name", controller: _groomController),
          GestureDetector(
            onTap: _pickDate,
            child: AbsorbPointer(
              child: LabeledField(label: 'Wedding date', controller: _dateController),
            ),
          ),
          LabeledField(label: 'Wedding location', controller: _locationController),
          LabeledField(label: 'App name (shown as your wedding\'s title)', controller: _appNameController),
        ],
      ),
    );
  }
}
