import 'dart:io';
import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:provider/provider.dart';

import '../../models/story_section.dart';
import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import '../../services/image_upload_service.dart';
import 'builder_widgets.dart';

class _StoryDraft {
  final TextEditingController title;
  final TextEditingController paragraph;
  String imageUrl;
  File? pendingImage;

  _StoryDraft({required this.title, required this.paragraph, required this.imageUrl});

  factory _StoryDraft.fromSection(StorySection s) => _StoryDraft(
        title: TextEditingController(text: s.title),
        paragraph: TextEditingController(text: s.paragraph),
        imageUrl: s.imageUrl,
      );

  factory _StoryDraft.empty() =>
      _StoryDraft(title: TextEditingController(), paragraph: TextEditingController(), imageUrl: '');
}

/// Mirrors the web designer's `OurStory.tsx` step: a repeatable list of
/// title/paragraph/image blocks, saved to `storySections[]`.
class OurStoryEditor extends StatefulWidget {
  final WeddingConfig config;
  const OurStoryEditor({super.key, required this.config});

  @override
  State<OurStoryEditor> createState() => _OurStoryEditorState();
}

class _OurStoryEditorState extends State<OurStoryEditor> {
  late bool _enabled;
  late List<_StoryDraft> _sections;
  bool _isUploading = false;

  final _writer = WeddingConfigWriter();
  final _images = ImageUploadService();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableStory;
    _sections = widget.config.storySections.map(_StoryDraft.fromSection).toList();
  }

  Future<void> _pickImageFor(int index) async {
    final file = await _images.pickImage();
    if (file != null) setState(() => _sections[index].pendingImage = file);
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    setState(() => _isUploading = true);
    final resolved = <StorySection>[];
    for (var i = 0; i < _sections.length; i++) {
      final draft = _sections[i];
      var imageUrl = draft.imageUrl;
      if (draft.pendingImage != null) {
        imageUrl = await _images.uploadStorySectionImage(uid, draft.pendingImage!);
      }
      resolved.add(StorySection(
        title: draft.title.text.trim(),
        paragraph: draft.paragraph.text.trim(),
        imageUrl: imageUrl,
      ));
    }
    setState(() => _isUploading = false);

    final updated = widget.config.copyWith(enableStory: _enabled, storySections: resolved);
    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Our Story',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: "Show an \"Our Story\" section",
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          const SectionHeader('Story sections'),
          for (var i = 0; i < _sections.length; i++)
            RemovableCard(
              onRemove: () => setState(() => _sections.removeAt(i)),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  ImagePickerTile(
                    isUploading: _isUploading,
                    onPick: () => _pickImageFor(i),
                    preview: _sections[i].pendingImage != null
                        ? Image.file(_sections[i].pendingImage!, fit: BoxFit.cover)
                        : _sections[i].imageUrl.isNotEmpty
                            ? CachedNetworkImage(imageUrl: _sections[i].imageUrl, fit: BoxFit.cover)
                            : const Center(child: Icon(Icons.add_photo_alternate, size: 32, color: Colors.grey)),
                  ),
                  const SizedBox(height: 12),
                  LabeledField(label: 'Title', controller: _sections[i].title),
                  LabeledField(label: 'Paragraph', controller: _sections[i].paragraph, maxLines: 4),
                ],
              ),
            ),
          AddButton(
            label: 'Add story section',
            onPressed: () => setState(() => _sections.add(_StoryDraft.empty())),
          ),
        ],
      ),
    );
  }
}
