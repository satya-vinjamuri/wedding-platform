import 'dart:io';
import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:provider/provider.dart';

import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import '../../services/image_upload_service.dart';
import 'builder_widgets.dart';

/// Mirrors the web designer's `SaveTheDate.tsx` step.
class SaveTheDateEditor extends StatefulWidget {
  final WeddingConfig config;
  const SaveTheDateEditor({super.key, required this.config});

  @override
  State<SaveTheDateEditor> createState() => _SaveTheDateEditorState();
}

class _SaveTheDateEditorState extends State<SaveTheDateEditor> {
  late bool _enabled;
  String? _imageUrl;
  File? _pendingImage;
  bool _isUploading = false;

  final _writer = WeddingConfigWriter();
  final _images = ImageUploadService();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableSaveDate;
    _imageUrl = widget.config.saveTheDateImageUrl;
  }

  Future<void> _pickImage() async {
    final file = await _images.pickImage();
    if (file != null) setState(() => _pendingImage = file);
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    var imageUrl = _imageUrl ?? '';
    if (_pendingImage != null) {
      setState(() => _isUploading = true);
      imageUrl = await _images.uploadSaveTheDateImage(uid, _pendingImage!);
      setState(() => _isUploading = false);
    }

    final updated = widget.config.copyWith(
      enableSaveDate: _enabled,
      saveTheDateImageUrl: imageUrl,
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Save the Date',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: 'Show a Save the Date announcement',
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          const SectionHeader('Announcement image'),
          ImagePickerTile(
            isUploading: _isUploading,
            onPick: _pickImage,
            preview: _pendingImage != null
                ? Image.file(_pendingImage!, fit: BoxFit.cover)
                : (_imageUrl?.isNotEmpty ?? false)
                    ? CachedNetworkImage(imageUrl: _imageUrl!, fit: BoxFit.cover)
                    : const Center(child: Icon(Icons.add_photo_alternate, size: 40, color: Colors.grey)),
          ),
        ],
      ),
    );
  }
}
