import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/registry_item.dart';
import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

class _RegistryDraft {
  final TextEditingController label;
  final TextEditingController url;
  _RegistryDraft({required this.label, required this.url});

  factory _RegistryDraft.fromItem(RegistryItem r) => _RegistryDraft(
        label: TextEditingController(text: r.label),
        url: TextEditingController(text: r.url),
      );

  factory _RegistryDraft.empty() =>
      _RegistryDraft(label: TextEditingController(), url: TextEditingController());
}

/// Mirrors the web designer's Registry step: a list of gift registry links.
class RegistryEditor extends StatefulWidget {
  final WeddingConfig config;
  const RegistryEditor({super.key, required this.config});

  @override
  State<RegistryEditor> createState() => _RegistryEditorState();
}

class _RegistryEditorState extends State<RegistryEditor> {
  late bool _enabled;
  late List<_RegistryDraft> _items;
  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableRegistry;
    _items = widget.config.registries.map(_RegistryDraft.fromItem).toList();
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    final updated = widget.config.copyWith(
      enableRegistry: _enabled,
      registries: _items
          .map((d) => RegistryItem(label: d.label.text.trim(), url: d.url.text.trim()))
          .where((r) => r.label.isNotEmpty || r.url.isNotEmpty)
          .toList(),
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Registry',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: 'Show registry section',
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          for (var i = 0; i < _items.length; i++)
            RemovableCard(
              onRemove: () => setState(() => _items.removeAt(i)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  LabeledField(label: 'Label (e.g. Crate & Barrel)', controller: _items[i].label),
                  LabeledField(label: 'URL', controller: _items[i].url, keyboardType: TextInputType.url),
                ],
              ),
            ),
          AddButton(label: 'Add registry link', onPressed: () => setState(() => _items.add(_RegistryDraft.empty()))),
        ],
      ),
    );
  }
}
