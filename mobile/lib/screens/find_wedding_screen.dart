import 'package:flutter/material.dart';
import '../theme/brand.dart';
import 'package:provider/provider.dart';

import '../providers/account_provider.dart';
import '../providers/wedding_config_provider.dart';
import '../services/code_service.dart';

/// The guest way in: no account needed. Find a wedding the same two ways as
/// weddesigner.io/search: by its wedding code, or by the couple's names and
/// the month and year of the wedding.
class FindWeddingScreen extends StatefulWidget {
  const FindWeddingScreen({super.key});

  @override
  State<FindWeddingScreen> createState() => _FindWeddingScreenState();
}

/// The code the website builds from the couple's full names and the wedding
/// month (web/src/lib/generateSlug.ts): "priya-shah-arjun-rao-2027-06".
String slugFromNames(String bride, String groom, int year, int month) {
  String norm(String s) => s.trim().toLowerCase().replaceAll(RegExp(r'\s+'), '-');
  return '${norm(bride)}-${norm(groom)}-$year-${month.toString().padLeft(2, '0')}';
}

const _months = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

class _FindWeddingScreenState extends State<FindWeddingScreen> {
  bool _byNames = false;
  final _code = TextEditingController();
  final _bride = TextEditingController();
  final _groom = TextEditingController();
  int? _month;
  int? _year;

  @override
  void dispose() {
    _code.dispose();
    _bride.dispose();
    _groom.dispose();
    super.dispose();
  }

  String? get _target {
    if (!_byNames) {
      final c = _code.text.trim().toLowerCase();
      return c.isEmpty ? null : c;
    }
    // At least one name (two letters in all) and the month.
    if ((_bride.text + _groom.text).trim().length < 2 || _month == null || _year == null) return null;
    return slugFromNames(_bride.text, _groom.text, _year!, _month!);
  }

  // Name search: the weddings to pick from (null before a search).
  WeddingSearch? _found;
  String? _searchMessage;

  /// Searches the couple's names on the backend and lists what it finds.
  /// If the backend can't answer, tries the code older weddings got from
  /// both full names, as before.
  Future<void> _searchNames(WeddingConfigProvider provider, String legacyCode) async {
    setState(() {
      _resolving = true;
      _found = null;
      _searchMessage = null;
    });
    try {
      final found = await CodeService().search(bride: _bride.text, groom: _groom.text, year: _year!, month: _month!);
      if (!mounted) return;
      setState(() {
        _found = found;
        if (found.results.isEmpty) {
          _searchMessage = 'No published wedding matches those names in that month. Check the spelling, or use the wedding code from your invitation.';
        }
      });
    } on CodeLookupException {
      if (!mounted) return;
      if (_bride.text.trim().isNotEmpty && _groom.text.trim().isNotEmpty) {
        await _open(provider, legacyCode);
      } else {
        setState(() => _searchMessage = "Couldn't search just now. Enter both names, or try again.");
      }
    } finally {
      if (mounted) setState(() => _resolving = false);
    }
  }

  /// Opens a wedding by its code and closes this screen once it's showing.
  Future<void> _open(WeddingConfigProvider provider, String code) async {
    final navigator = Navigator.of(context);
    await provider.loadWedding(code);
    // Found: close this screen so the wedding is the only thing showing,
    // not a page on top of it.
    if (mounted && provider.isLoaded && provider.config != null) {
      navigator.popUntil((route) => route.isFirst);
    }
  }

  static String _longDate(String ymd) {
    final p = ymd.split('-').map(int.tryParse).toList();
    if (p.length != 3 || p.contains(null)) return ymd;
    return '${_months[p[1]! - 1]} ${p[2]}, ${p[0]}';
  }

  // Looking up a typed wedding code with the backend, before loading it.
  bool _resolving = false;
  // The code typed was an invitation code, not a wedding code.
  bool _isInvite = false;

  /// The wedding code to load. The backend reads what was typed with the same
  /// rules as the website (backend/lib/codes.js), so any code the website
  /// accepts works here. If the backend can't be reached, the code as typed.
  Future<String?> _codeToLoad(String target) async {
    setState(() {
      _resolving = true;
      _isInvite = false;
    });
    try {
      final match = await CodeService().resolve(_code.text);
      if (match != null && match.isInvite) {
        if (mounted) setState(() => _isInvite = true);
        return null;
      }
      return match != null && match.isWedding ? match.code : target;
    } on CodeLookupException {
      return target;
    } finally {
      if (mounted) setState(() => _resolving = false);
    }
  }

  Future<void> _submit(WeddingConfigProvider provider) async {
    var target = _target;
    if (provider.isLoading || _resolving || target == null) return;
    FocusScope.of(context).unfocus();
    if (_byNames) return _searchNames(provider, target);
    target = await _codeToLoad(target);
    if (target == null || !mounted) return;
    await _open(provider, target);
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<WeddingConfigProvider>();
    final signedIn = context.watch<AccountProvider>().isSignedIn;
    final thisYear = DateTime.now().year;
    // Same years the website offers: last year and the next three.
    final years = [for (var y = thisYear - 1; y <= thisYear + 3; y++) y];

    return Scaffold(
      appBar: AppBar(
      ),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 32.0),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  'Find your wedding',
                  style: Brand.serif(fontSize: 28, fontWeight: FontWeight.bold),
                ),
                const SizedBox(height: 8),
                Text(
                  signedIn
                      ? "Look at a wedding by its code or the couple's names. To join it, use Join a wedding."
                      : 'No account needed. Use the code from your invitation, or search by the couple\'s names.',
                  style: TextStyle(fontSize: 14, color: Brand.mutedInk),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 24),
                SegmentedButton<bool>(
                  segments: const [
                    ButtonSegment(value: false, label: Text('Wedding code'), icon: Icon(Icons.tag)),
                    ButtonSegment(value: true, label: Text("Couple's names"), icon: Icon(Icons.people_outline)),
                  ],
                  selected: {_byNames},
                  showSelectedIcon: false,
                  onSelectionChanged: (v) => setState(() {
                    _byNames = v.first;
                    _found = null;
                    _searchMessage = null;
                  }),
                ),
                const SizedBox(height: 20),
                if (!_byNames)
                  TextField(
                    controller: _code,
                    textInputAction: TextInputAction.go,
                    autocorrect: false,
                    onChanged: (_) => setState(() {}),
                    onSubmitted: (_) => _submit(provider),
                    decoration: const InputDecoration(
                      border: OutlineInputBorder(),
                      labelText: 'Wedding code',
                      hintText: 'e.g. priya-and-arjun',
                      prefixIcon: Icon(Icons.search),
                    ),
                  )
                else ...[
                  TextField(
                    controller: _bride,
                    textCapitalization: TextCapitalization.words,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(border: OutlineInputBorder(), labelText: "Bride's name"),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _groom,
                    textCapitalization: TextCapitalization.words,
                    onChanged: (_) => setState(() {}),
                    decoration: const InputDecoration(border: OutlineInputBorder(), labelText: "Groom's name"),
                  ),
                  const SizedBox(height: 12),
                  Row(children: [
                    Expanded(
                      child: DropdownButtonFormField<int>(
                        value: _month,
                        decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Month'),
                        items: [for (var i = 0; i < 12; i++) DropdownMenuItem(value: i + 1, child: Text(_months[i]))],
                        onChanged: (v) => setState(() => _month = v),
                      ),
                    ),
                    const SizedBox(width: 12),
                    SizedBox(
                      width: 110,
                      child: DropdownButtonFormField<int>(
                        value: _year,
                        decoration: const InputDecoration(border: OutlineInputBorder(), labelText: 'Year'),
                        items: [for (final y in years) DropdownMenuItem(value: y, child: Text('$y'))],
                        onChanged: (v) => setState(() => _year = v),
                      ),
                    ),
                  ]),
                  const SizedBox(height: 8),
                  Text(
                    'First names are enough, and either name works in either box.',
                    style: TextStyle(fontSize: 12, color: Brand.mutedInk),
                  ),
                ],
                const SizedBox(height: 16),
                if (_byNames && _searchMessage != null)
                  Text(_searchMessage!, style: const TextStyle(color: Brand.danger), textAlign: TextAlign.center)
                else if (_isInvite && !_byNames)
                  const Text(
                    "That's an invitation code. Sign in, then choose Join a wedding and enter it there.",
                    style: TextStyle(color: Brand.danger),
                    textAlign: TextAlign.center,
                  )
                else if (provider.notFound)
                  Text(
                    _byNames
                        ? 'No wedding found for those names and date. Try the wedding code from your invitation.'
                        : 'No wedding found for that code.',
                    style: const TextStyle(color: Brand.danger),
                    textAlign: TextAlign.center,
                  ),
                if (provider.hasError)
                  Text(provider.errorMessage ?? 'Something went wrong.', style: const TextStyle(color: Brand.danger)),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: provider.isLoading || _resolving || _target == null ? null : () => _submit(provider),
                    style: ElevatedButton.styleFrom(
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: provider.isLoading || _resolving
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                          )
                        : Text(_byNames ? 'Search' : 'Find wedding'),
                  ),
                ),
                if (_byNames && _found != null && _found!.results.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  Text(
                    _found!.results.length == 1
                        ? '1 wedding found'
                        : '${_found!.results.length} weddings found${_found!.tooBroad ? '. Showing the first 10: add a surname to narrow it down.' : ''}',
                    style: TextStyle(fontSize: 13, color: Brand.mutedInk),
                  ),
                  const SizedBox(height: 8),
                  for (final w in _found!.results)
                    Card(
                      key: ValueKey('search-result-${w.code}'),
                      child: ListTile(
                        title: Text(w.coupleName),
                        subtitle: Text([if (w.weddingDate.isNotEmpty) _longDate(w.weddingDate), if (w.location.isNotEmpty) w.location].join(' · ')),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: provider.isLoading ? null : () => _open(provider, w.code),
                      ),
                    ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
