import 'dart:io';
import 'package:flutter/material.dart';
import 'package:cached_network_image/cached_network_image.dart';
import 'package:provider/provider.dart';

import '../../models/party_member.dart';
import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import '../../services/image_upload_service.dart';
import 'builder_widgets.dart';

class _MemberDraft {
  final TextEditingController name;
  final TextEditingController role;
  final TextEditingController relation;
  String imageUrl;
  File? pendingImage;

  _MemberDraft({
    required this.name,
    required this.role,
    required this.relation,
    required this.imageUrl,
  });

  factory _MemberDraft.fromMember(PartyMember m) => _MemberDraft(
        name: TextEditingController(text: m.name),
        role: TextEditingController(text: m.role),
        relation: TextEditingController(text: m.relation),
        imageUrl: m.imageUrl,
      );

  factory _MemberDraft.empty() => _MemberDraft(
        name: TextEditingController(),
        role: TextEditingController(),
        relation: TextEditingController(),
        imageUrl: '',
      );
}

/// Mirrors the web designer's `WeddingParty.tsx` step: bride's side and
/// groom's side party members, each with name/role/relation/photo.
class WeddingPartyEditor extends StatefulWidget {
  final WeddingConfig config;
  const WeddingPartyEditor({super.key, required this.config});

  @override
  State<WeddingPartyEditor> createState() => _WeddingPartyEditorState();
}

class _WeddingPartyEditorState extends State<WeddingPartyEditor> {
  late bool _enabled;
  late List<_MemberDraft> _bride;
  late List<_MemberDraft> _groom;
  bool _isUploading = false;

  final _writer = WeddingConfigWriter();
  final _images = ImageUploadService();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableWeddingParty;
    _bride = widget.config.bridalParty.map(_MemberDraft.fromMember).toList();
    _groom = widget.config.groomParty.map(_MemberDraft.fromMember).toList();
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    setState(() => _isUploading = true);
    Future<List<PartyMember>> resolve(List<_MemberDraft> drafts, String role) async {
      final result = <PartyMember>[];
      for (var i = 0; i < drafts.length; i++) {
        final d = drafts[i];
        var imageUrl = d.imageUrl;
        if (d.pendingImage != null) {
          imageUrl = await _images.uploadPartyMemberImage(uid, role, d.pendingImage!);
        }
        result.add(PartyMember(
          name: d.name.text.trim(),
          role: d.role.text.trim(),
          relation: d.relation.text.trim(),
          imageUrl: imageUrl,
        ));
      }
      return result;
    }

    final bridalParty = await resolve(_bride, 'bride');
    final groomParty = await resolve(_groom, 'groom');
    setState(() => _isUploading = false);

    final updated = widget.config.copyWith(
      enableWeddingParty: _enabled,
      bridalParty: bridalParty,
      groomParty: groomParty,
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  Widget _memberCard(_MemberDraft d, VoidCallback onPickImage, VoidCallback onRemove) {
    return RemovableCard(
      onRemove: onRemove,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ImagePickerTile(
            isUploading: _isUploading,
            onPick: onPickImage,
            preview: d.pendingImage != null
                ? Image.file(d.pendingImage!, fit: BoxFit.cover)
                : d.imageUrl.isNotEmpty
                    ? CachedNetworkImage(imageUrl: d.imageUrl, fit: BoxFit.cover)
                    : const Center(child: Icon(Icons.person, size: 32, color: Colors.grey)),
          ),
          const SizedBox(height: 12),
          LabeledField(label: 'Name', controller: d.name),
          LabeledField(label: 'Role (e.g. Maid of Honor)', controller: d.role),
          LabeledField(label: 'Relation (e.g. Sister)', controller: d.relation),
        ],
      ),
    );
  }

  Widget _sideEditor(String heading, List<_MemberDraft> members, String role) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(heading),
        for (var i = 0; i < members.length; i++)
          _memberCard(
            members[i],
            () async {
              final file = await _images.pickImage();
              if (file != null) setState(() => members[i].pendingImage = file);
            },
            () => setState(() => members.removeAt(i)),
          ),
        AddButton(label: 'Add $heading member', onPressed: () => setState(() => members.add(_MemberDraft.empty()))),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Wedding Party',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: 'Show wedding party section',
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          _sideEditor("Bride's Side", _bride, 'bride'),
          _sideEditor("Groom's Side", _groom, 'groom'),
        ],
      ),
    );
  }
}
