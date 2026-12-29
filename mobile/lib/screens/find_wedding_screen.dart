import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:provider/provider.dart';

import '../providers/wedding_config_provider.dart';

/// Wedding-code lookup screen, reached from the home screen's "Find
/// Wedding" action.
class FindWeddingScreen extends StatefulWidget {
  const FindWeddingScreen({super.key});

  @override
  State<FindWeddingScreen> createState() => _FindWeddingScreenState();
}

class _FindWeddingScreenState extends State<FindWeddingScreen> {
  final _controller = TextEditingController();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _submit(WeddingConfigProvider provider) {
    if (provider.isLoading) return;
    FocusScope.of(context).unfocus();
    provider.loadWedding(_controller.text);
  }

  @override
  Widget build(BuildContext context) {
    final provider = context.watch<WeddingConfigProvider>();

    return Scaffold(
      backgroundColor: const Color(0xFFF7F5F1),
      appBar: AppBar(
        backgroundColor: Colors.transparent,
        elevation: 0,
        foregroundColor: Colors.black,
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
                  style: GoogleFonts.playfairDisplay(
                    fontSize: 28,
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Enter your wedding code to get started',
                  style: GoogleFonts.merriweather(
                    fontSize: 14,
                    color: Colors.grey[600],
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 32),
                TextField(
                  controller: _controller,
                  textInputAction: TextInputAction.go,
                  autocorrect: false,
                  onSubmitted: (_) => _submit(provider),
                  decoration: const InputDecoration(
                    border: OutlineInputBorder(),
                    labelText: 'Wedding code (e.g. satya-and-priya)',
                    prefixIcon: Icon(Icons.search),
                  ),
                ),
                const SizedBox(height: 16),
                if (provider.notFound)
                  const Text(
                    'No wedding found for that code.',
                    style: TextStyle(color: Colors.red),
                  ),
                if (provider.hasError)
                  Text(
                    provider.errorMessage ?? 'Something went wrong.',
                    style: const TextStyle(color: Colors.red),
                  ),
                const SizedBox(height: 8),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: provider.isLoading ? null : () => _submit(provider),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.black,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                    ),
                    child: provider.isLoading
                        ? const SizedBox(
                            height: 20,
                            width: 20,
                            child: CircularProgressIndicator(
                              color: Colors.white,
                              strokeWidth: 2,
                            ),
                          )
                        : const Text('Find Wedding'),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
