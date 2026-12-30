import 'package:flutter/material.dart';
import '../theme/brand.dart';
import 'package:provider/provider.dart';

import '../providers/wedding_config_provider.dart';
import 'find_wedding_screen.dart';
import 'login_screen.dart';

/// App landing screen — brand mark + two entry actions (find a wedding by
/// code without an account, or log in: couple, wedding party, guest or
/// vendor). If a wedding code was remembered from a
/// prior session, it auto-loads in the background while this is shown.
class HomeScreen extends StatefulWidget {
  final String? prefilledSlug;
  const HomeScreen({super.key, this.prefilledSlug});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  @override
  void initState() {
    super.initState();
    if (widget.prefilledSlug != null && widget.prefilledSlug!.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) {
          context.read<WeddingConfigProvider>().loadWedding(widget.prefilledSlug!);
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    void go(Widget screen) => Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset('assets/images/floral-bg-2.jpg', fit: BoxFit.cover, cacheWidth: 900),
          Container(color: Brand.background.withValues(alpha: 0.9)),
          SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 32),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text('WEDDING WEBSITES & RSVPS', style: Brand.eyebrow(color: Brand.rose), textAlign: TextAlign.center),
                    const SizedBox(height: 16),
                    Brand.wordmark(fontSize: 36),
                    const SizedBox(height: 14),
                    Text(
                      'Your wedding, beautifully planned.',
                      textAlign: TextAlign.center,
                      style: Brand.serif(fontSize: 18, color: Brand.mutedInk).copyWith(fontStyle: FontStyle.italic),
                    ),
                    const SizedBox(height: 48),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () => go(const FindWeddingScreen()),
                        child: const Text("I'm a guest"),
                      ),
                    ),
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton(
                        onPressed: () => go(const LoginScreen(forCouple: true)),
                        child: const Text("We're the couple"),
                      ),
                    ),
                    const SizedBox(height: 16),
                    TextButton(
                      onPressed: () => go(const LoginScreen(forCouple: false)),
                      child: const Text(
                        'Invited to help, or in the wedding party? Sign in',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 13, color: Brand.mutedInk, decoration: TextDecoration.underline),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
