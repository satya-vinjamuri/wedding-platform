import 'package:flutter/material.dart';
import '../../theme/brand.dart';
import 'package:provider/provider.dart';

import '../../providers/account_provider.dart';
import '../../providers/wedding_config_provider.dart';
import '../../services/auth_service.dart';
import '../../services/members_service.dart';

/// Signs out everywhere: closes any open wedding and returns to the start.
Future<void> signOutEverywhere(BuildContext context) async {
  final account = context.read<AccountProvider>();
  final config = context.read<WeddingConfigProvider>();
  Navigator.of(context).popUntil((route) => route.isFirst);
  config.unloadMemberWedding();
  await account.signOut();
}

/// The account icon in the app bar: log out, or delete the account.
class AccountMenuButton extends StatelessWidget {
  final Color color;
  const AccountMenuButton({super.key, this.color = Brand.ink});

  @override
  Widget build(BuildContext context) {
    return PopupMenuButton<String>(
      tooltip: 'Account',
      icon: Icon(Icons.account_circle, color: color),
      onSelected: (value) {
        if (value == 'logout') {
          signOutEverywhere(context);
        } else if (value == 'delete') {
          showDialog<void>(context: context, builder: (_) => const DeleteAccountDialog());
        }
      },
      itemBuilder: (_) => [
        PopupMenuItem(
          enabled: false,
          child: Text(context.read<AccountProvider>().email, style: const TextStyle(fontSize: 12)),
        ),
        const PopupMenuItem(
          value: 'logout',
          child: ListTile(leading: Icon(Icons.logout), title: Text('Log out')),
        ),
        const PopupMenuItem(
          value: 'delete',
          child: ListTile(
            leading: Icon(Icons.delete_forever, color: Brand.danger),
            title: Text('Delete account', style: TextStyle(color: Brand.danger)),
          ),
        ),
      ],
    );
  }
}

/// Confirms and deletes the account (App Store Guideline 5.1.1(v)), for every
/// role. Asks for the password again because Firebase requires a recent
/// sign-in.
class DeleteAccountDialog extends StatefulWidget {
  const DeleteAccountDialog({super.key});

  @override
  State<DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<DeleteAccountDialog> {
  final _password = TextEditingController();
  bool _deleting = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _delete() async {
    if (_password.text.isEmpty) {
      setState(() => _error = 'Enter your password to confirm.');
      return;
    }
    setState(() {
      _deleting = true;
      _error = null;
    });
    final account = context.read<AccountProvider>();
    final config = context.read<WeddingConfigProvider>();
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    try {
      await account.deleteAccount(_password.text);
      config.unloadMemberWedding();
      navigator.popUntil((route) => route.isFirst);
      messenger.showSnackBar(const SnackBar(content: Text('Your account has been deleted.')));
    } on AuthException catch (e) {
      if (mounted) setState(() { _deleting = false; _error = e.message; });
    } on MembersException catch (e) {
      if (mounted) setState(() { _deleting = false; _error = e.message; });
    } catch (_) {
      if (mounted) {
        setState(() {
          _deleting = false;
          _error = "We couldn't delete your account. Please try again.";
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ownsWedding = context.read<AccountProvider>().hasOwnWedding;
    return AlertDialog(
      title: const Text('Delete your account?'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            ownsWedding
                ? 'This permanently deletes your account, your wedding site and app, '
                    'your guest list and RSVPs, your photos, and your wedding\'s chats. '
                    'It also takes you out of any other weddings. It can\'t be undone.'
                : 'This permanently deletes your account and takes you out of every '
                    'wedding you belong to. It can\'t be undone.',
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _password,
            obscureText: true,
            enabled: !_deleting,
            decoration: const InputDecoration(labelText: 'Password', border: OutlineInputBorder()),
            onSubmitted: (_) => _delete(),
          ),
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(color: Brand.danger)),
          ],
        ],
      ),
      actions: [
        TextButton(
          onPressed: _deleting ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        TextButton(
          onPressed: _deleting ? null : _delete,
          style: TextButton.styleFrom(foregroundColor: Brand.danger),
          child: Text(_deleting ? 'Deleting…' : 'Delete account'),
        ),
      ],
    );
  }
}
