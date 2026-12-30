import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';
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
  static const _brandBlack = Color(0xFF0D0208);
  static const _titleColor = Color(0xFF1A1A1A);
  static const _taglineColor = Color(0xFF9A8890);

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
    return Scaffold(
      body: Stack(
        fit: StackFit.expand,
        children: [
          Image.asset('assets/images/floral-bg-2.jpg', fit: BoxFit.cover),
          Container(color: Colors.white.withValues(alpha: 0.8)),
          SafeArea(
            child: Center(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 40),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 56,
                      height: 56,
                      margin: const EdgeInsets.only(bottom: 24),
                      decoration: const BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.fromBorderSide(
                          BorderSide(color: _brandBlack, width: 1.5),
                        ),
                      ),
                      child: const Icon(Icons.favorite, color: _brandBlack, size: 22),
                    ),
                    Text(
                      'WedDesigner',
                      textAlign: TextAlign.center,
                      style: GoogleFonts.playfairDisplay(
                        fontSize: 34,
                        fontWeight: FontWeight.w600,
                        color: _titleColor,
                        letterSpacing: 0.3,
                        height: 1,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'YOUR WEDDING, BEAUTIFULLY PLANNED',
                      textAlign: TextAlign.center,
                      style: GoogleFonts.inter(
                        fontSize: 14,
                        letterSpacing: 1.5,
                        color: _taglineColor,
                      ),
                    ),
                    const SizedBox(height: 56),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => const FindWeddingScreen()),
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: _brandBlack,
                          foregroundColor: Colors.white,
                          minimumSize: const Size.fromHeight(52),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                          ),
                          elevation: 0,
                        ),
                        child: Text(
                          "I'm a guest",
                          style: GoogleFonts.inter(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.3,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    SizedBox(
                      width: double.infinity,
                      child: OutlinedButton(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute(builder: (_) => const LoginScreen(forCouple: true)),
                        ),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: _titleColor,
                          side: const BorderSide(color: _titleColor, width: 1.5),
                          minimumSize: const Size.fromHeight(52),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                        child: Text(
                          "We're the couple",
                          style: GoogleFonts.inter(
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.3,
                          ),
                        ),
                      ),
                    ),
                    const SizedBox(height: 18),
                    TextButton(
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const LoginScreen(forCouple: false)),
                      ),
                      child: Text(
                        'Invited to help, or in the wedding party? Sign in',
                        textAlign: TextAlign.center,
                        style: GoogleFonts.inter(fontSize: 13, color: _taglineColor, decoration: TextDecoration.underline),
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
