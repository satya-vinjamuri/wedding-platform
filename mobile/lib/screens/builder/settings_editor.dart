import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../models/registry_item.dart';
import '../../models/wedding_config.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/wedding_config_writer.dart';
import 'builder_widgets.dart';

class _FaqDraft {
  final TextEditingController question;
  final TextEditingController answer;

  /// The saved FAQ this draft was opened from, if any.
  final FaqItem? original;
  _FaqDraft({required this.question, required this.answer, this.original});

  factory _FaqDraft.fromItem(FaqItem f) => _FaqDraft(
        question: TextEditingController(text: f.displayQuestion),
        answer: TextEditingController(text: f.answer),
        original: f,
      );

  factory _FaqDraft.empty() =>
      _FaqDraft(question: TextEditingController(), answer: TextEditingController());

  /// Keeps the web's preset question if the wording is unchanged; anything
  /// typed in the app is stored the way the web stores "type your own".
  FaqItem toItem() {
    final text = question.text.trim();
    final ans = answer.text.trim();
    final o = original;
    if (o != null && text == o.displayQuestion) {
      return FaqItem(question: o.question, customQuestion: o.customQuestion, answer: ans);
    }
    if (text.isEmpty) return FaqItem(question: '', answer: ans);
    return FaqItem(question: FaqItem.customQuestionKey, customQuestion: text, answer: ans);
  }
}

class _ContactDraft {
  final TextEditingController name;
  final TextEditingController phone;
  final TextEditingController email;
  _ContactDraft({required this.name, required this.phone, required this.email});

  factory _ContactDraft.fromItem(ContactInfo c) => _ContactDraft(
        name: TextEditingController(text: c.name),
        phone: TextEditingController(text: c.phone),
        email: TextEditingController(text: c.email),
      );

  factory _ContactDraft.empty() => _ContactDraft(
        name: TextEditingController(),
        phone: TextEditingController(),
        email: TextEditingController(),
      );
}

/// Mirrors the web designer's Settings step (FAQs, contacts) plus the
/// password-protection fields, which live alongside "Settings" on web
/// (there's no dedicated password step in FormState — it's part of the
/// same settings group).
class SettingsEditor extends StatefulWidget {
  final WeddingConfig config;
  const SettingsEditor({super.key, required this.config});

  @override
  State<SettingsEditor> createState() => _SettingsEditorState();
}

class _SettingsEditorState extends State<SettingsEditor> {
  late bool _enabled;
  late List<_FaqDraft> _faqs;
  late List<_ContactDraft> _contacts;

  late bool _enablePassword;
  late final TextEditingController _passwordController;
  late bool _enableAdminPassword;
  late final TextEditingController _adminPasswordController;

  final _writer = WeddingConfigWriter();

  @override
  void initState() {
    super.initState();
    _enabled = widget.config.enableSettings;
    _faqs = widget.config.faqs.map(_FaqDraft.fromItem).toList();
    _contacts = widget.config.contactInfo.map(_ContactDraft.fromItem).toList();
    _enablePassword = widget.config.enablePassword;
    _passwordController = TextEditingController(text: widget.config.appPassword);
    _enableAdminPassword = widget.config.enableAdminPassword;
    _adminPasswordController = TextEditingController(text: widget.config.adminAppPassword);
  }

  Future<void> _save() async {
    final uid = context.read<WeddingConfigProvider>().ownerUid;
    if (uid == null) return;

    final updated = widget.config.copyWith(
      enableSettings: _enabled,
      faqs: _faqs
          .map((d) => d.toItem())
          .where((f) => f.displayQuestion.isNotEmpty || f.answer.isNotEmpty)
          .toList(),
      contactInfo: _contacts
          .map((d) => ContactInfo(
                name: d.name.text.trim(),
                phone: d.phone.text.trim(),
                email: d.email.text.trim(),
              ))
          .where((c) => c.name.isNotEmpty)
          .toList(),
      enablePassword: _enablePassword,
      appPassword: _passwordController.text,
      enableAdminPassword: _enableAdminPassword,
      adminAppPassword: _adminPasswordController.text,
    );

    await _writer.saveChanges(uid, widget.config, updated);
    if (mounted) context.read<WeddingConfigProvider>().applyLocalUpdate(updated);
  }

  @override
  Widget build(BuildContext context) {
    return EditorScaffold(
      title: 'Settings & FAQs',
      onSave: _save,
      bodyBuilder: (ctx) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          ToggleRow(
            label: 'Show settings/help section to guests',
            value: _enabled,
            onChanged: (v) => setState(() => _enabled = v),
          ),
          const SectionHeader('FAQs'),
          for (var i = 0; i < _faqs.length; i++)
            RemovableCard(
              onRemove: () => setState(() => _faqs.removeAt(i)),
              child: Column(
                children: [
                  LabeledField(label: 'Question', controller: _faqs[i].question),
                  LabeledField(label: 'Answer', controller: _faqs[i].answer, maxLines: 3),
                ],
              ),
            ),
          AddButton(label: 'Add FAQ', onPressed: () => setState(() => _faqs.add(_FaqDraft.empty()))),
          const SectionHeader('Contacts'),
          for (var i = 0; i < _contacts.length; i++)
            RemovableCard(
              onRemove: () => setState(() => _contacts.removeAt(i)),
              child: Column(
                children: [
                  LabeledField(label: 'Name', controller: _contacts[i].name),
                  LabeledField(label: 'Phone', controller: _contacts[i].phone, keyboardType: TextInputType.phone),
                  LabeledField(label: 'Email', controller: _contacts[i].email, keyboardType: TextInputType.emailAddress),
                ],
              ),
            ),
          AddButton(label: 'Add contact', onPressed: () => setState(() => _contacts.add(_ContactDraft.empty()))),
          const SectionHeader('Password protection'),
          ToggleRow(
            label: 'Require a password for guests',
            value: _enablePassword,
            onChanged: (v) => setState(() => _enablePassword = v),
          ),
          LabeledField(label: 'Guest password', controller: _passwordController),
          ToggleRow(
            label: 'Separate admin password',
            value: _enableAdminPassword,
            onChanged: (v) => setState(() => _enableAdminPassword = v),
          ),
          LabeledField(label: 'Admin password', controller: _adminPasswordController),
        ],
      ),
    );
  }
}
