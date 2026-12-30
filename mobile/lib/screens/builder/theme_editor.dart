import 'dart:io';
import 'package:flutter/material.dart';
import '../../theme/brand.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import '../../services/image_upload_service.dart';
import 'builder_widgets.dart';

const _kSwatches = [
  '#B0848B', '#D8A7B1', '#8E7DBE', '#7C9EB2', '#A3B18A',
  '#E9C46A', '#E76F51', '#264653', '#000000', '#4A4A4A',
];

/// Mirrors the web designer's `Themes.tsx` step: font, accent color, font
/// color, and background image — applied at runtime by `WeddingTheme`.
class ThemeEditor extends StatefulWidget {
  final WeddingConfig config;
  const ThemeEditor({super.key, required this.config});

  @override
  State<ThemeEditor> createState() => _ThemeEditorState();
}

class _ThemeEditorState extends State<ThemeEditor> {
  late String _font;
  late String _color;
  late String _fontColor;
  String? _backgroundImageUrl;
  File? _pendingImage;
  bool _isUploadingImage = false;

  final _writer = WeddingConfigWriter();
  final _images = ImageUploadService();

  static const _fonts = ['Serif', 'Sans', 'Script'];

  @override
  void initState() {
    super.initState();
    _font = widget.config.selectedFont;
    _color = widget.config.selectedColor;
    _fontColor = widget.config.selectedFontColor;
    _backgroundImageUrl = widget.config.backgroundImageUrl;
  }

  Future<void> _pickBackgroundImage() async {
    final file = await _images.pickImage();
    if (file != null) setState(() => _pendingImage = file);
  }

  Widget _colorRow(String current, ValueChanged<String> onPick) {
    return Wrap(
      spacing: 10,
      runSpacing: 10,
      children: _kSwatches.map((hex) {
        final color = Color(int.parse('FF${hex.replaceAll('#', '')}', radix: 16));
        final isSelected = current.toUpperCase() == hex.toUpperCase();
        return GestureDetector(
          onTap: () => onPick(hex),
          child: Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: color,
              shape: BoxShape.circle,
              border: Border.all(
                color: isSelected ? Brand.rose : Brand.border,
                width: isSelected ? 3 : 1,
              ),
            ),
          ),
        );
      }).toList(),
    );
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    var backgroundImageUrl = _backgroundImageUrl ?? '';
    if (_pendingImage != null) {
      setState(() => _isUploadingImage = true);
      backgroundImageUrl = await _images.uploadBackgroundImage(uid, _pendingImage!);
      setState(() => _isUploadingImage = false);
    }

    final updated = widget.config.copyWith(
      selectedFont: _font,
      selectedColor: _color,
      selectedFontColor: _fontColor,
      backgroundImageUrl: backgroundImageUrl,
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Theme',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader('Font'),
          DropdownButtonFormField<String>(
            value: _font,
            decoration: const InputDecoration(border: OutlineInputBorder()),
            items: _fonts.map((f) => DropdownMenuItem(value: f, child: Text(f))).toList(),
            onChanged: (v) => setState(() => _font = v ?? _font),
          ),
          const SectionHeader('Accent color'),
          _colorRow(_color, (hex) => setState(() => _color = hex)),
          const SectionHeader('Text color'),
          _colorRow(_fontColor, (hex) => setState(() => _fontColor = hex)),
          const SectionHeader('Background image'),
          ImagePickerTile(
            isUploading: _isUploadingImage,
            onPick: _pickBackgroundImage,
            preview: _pendingImage != null
                ? Image.file(_pendingImage!, fit: BoxFit.cover)
                : (_backgroundImageUrl?.isNotEmpty ?? false)
                    ? CachedNetworkImage(imageUrl: _backgroundImageUrl!, fit: BoxFit.cover)
                    : const Center(child: Icon(Icons.add_photo_alternate, size: 40, color: Colors.grey)),
          ),
        ],
      ),
    );
  }
}
