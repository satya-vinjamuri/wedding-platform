// A couple's theme in the app must look like their website
// (web/src/components/website/WeddingSite.tsx, web/src/lib/theme.ts).
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';

import 'package:flutter_template/theme/wedding_theme.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  // Only the styles' sizes are checked: no font files are fetched.
  setUpAll(() => GoogleFonts.config.allowRuntimeFetching = false);

  const style = SiteStyle(bg: Color(0xFFEECAC4), ink: Color(0xFF5F0F40), dark: false, font: 'Script');

  // The font files themselves aren't in tests; their failed loads are ignored.
  double? sizeOf(String font) {
    double? size;
    runZonedGuarded(() => size = style.copyWith(font: font).display(fontSize: 32).fontSize, (_, __) {});
    return size;
  }

  test('Script headings are the size the site uses', () {
    expect(sizeOf('Script'), 32);
    expect(sizeOf('Serif'), 32);
    expect(sizeOf('Sans'), 32);
  });

  test('small capitals match the site: 12 px, 0.3em apart', () {
    final e = style.eyebrow();
    expect(e.fontSize, 12);
    expect(e.letterSpacing, closeTo(3.6, 0.001));
  });
}
