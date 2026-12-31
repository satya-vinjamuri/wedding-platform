import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../models/wedding_config.dart';
import 'brand.dart';

/// A couple's own style, the same as their wedding website
/// (web/src/lib/theme.ts → siteTheme): the page in their background colour,
/// text in their text colour (or a readable fallback), their typeface for
/// headings only, cards and lines tinted from the text colour.
class SiteStyle extends ThemeExtension<SiteStyle> {
  const SiteStyle({
    required this.bg,
    required this.ink,
    required this.dark,
    required this.font,
  });

  final Color bg;
  final Color ink;
  final bool dark;

  /// 'Serif' | 'Sans' | 'Script', as the couple chose.
  final String font;

  /// Card fill, like the site's: a light wash over the page.
  Color get card => dark ? Colors.white.withValues(alpha: 0.07) : Colors.white.withValues(alpha: 0.6);

  /// Lines and borders: the text colour at 16%.
  Color get line => ink.withValues(alpha: 0.16);

  /// Secondary text.
  Color get soft => ink.withValues(alpha: 0.7);

  /// The couple's heading typeface.
  TextStyle display({double fontSize = 32, FontWeight? fontWeight, Color? color, double? height}) {
    final c = color ?? ink;
    switch (font.toLowerCase()) {
      case 'script':
        // Same size as the site's Script headings (no enlarging).
        return GoogleFonts.dancingScript(fontSize: fontSize, fontWeight: fontWeight ?? FontWeight.w500, color: c, height: height);
      case 'sans':
        return TextStyle(fontFamily: Brand.sans, fontSize: fontSize, fontWeight: fontWeight ?? FontWeight.w600, color: c, height: height);
      case 'serif':
      default:
        return GoogleFonts.playfairDisplay(fontSize: fontSize, fontWeight: fontWeight ?? FontWeight.w500, color: c, height: height);
    }
  }

  /// The site's small spaced capitals ("JOIN US"): 12 px, 0.3em apart, as
  /// WeddingSite.tsx's text-xs tracking-[0.3em].
  TextStyle eyebrow() => TextStyle(
        fontFamily: Brand.sans,
        fontSize: 12,
        fontWeight: FontWeight.w600,
        letterSpacing: 12 * 0.3,
        color: ink.withValues(alpha: 0.6),
      );

  static SiteStyle of(BuildContext context) =>
      Theme.of(context).extension<SiteStyle>() ??
      const SiteStyle(bg: Color(0xFFFAF6F0), ink: Color(0xFF5F0F40), dark: false, font: 'Serif');

  @override
  SiteStyle copyWith({Color? bg, Color? ink, bool? dark, String? font}) =>
      SiteStyle(bg: bg ?? this.bg, ink: ink ?? this.ink, dark: dark ?? this.dark, font: font ?? this.font);

  @override
  SiteStyle lerp(ThemeExtension<SiteStyle>? other, double t) {
    if (other is! SiteStyle) return this;
    return SiteStyle(
      bg: Color.lerp(bg, other.bg, t)!,
      ink: Color.lerp(ink, other.ink, t)!,
      dark: t < 0.5 ? dark : other.dark,
      font: t < 0.5 ? font : other.font,
    );
  }
}

/// Builds the app's theme from a couple's [WeddingConfig], for guests and
/// members viewing their wedding. The couple's builder uses [Brand.theme].
class WeddingTheme {
  WeddingTheme._();

  static const defaultBg = Color(0xFFFAF6F0);
  static const defaultInk = Color(0xFF5F0F40);

  static Color? _hex(String value) {
    final hex = value.replaceAll('#', '').trim();
    if (hex.length != 6) return null;
    final v = int.tryParse(hex, radix: 16);
    return v == null ? null : Color(0xFF000000 | v);
  }

  /// The same relative luminance the website uses.
  static double luminance(Color c) {
    double ch(double v) => v <= 0.03928 ? v / 12.92 : math.pow((v + 0.055) / 1.055, 2.4).toDouble();
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  }

  static double contrast(Color a, Color b) {
    final la = luminance(a), lb = luminance(b);
    final hi = math.max(la, lb), lo = math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }

  /// The couple's colours with the website's safety rule: never unreadable
  /// text, falling back to near-black or white.
  static SiteStyle styleFor(WeddingConfig config) {
    final bg = _hex(config.selectedColor) ?? defaultBg;
    var ink = _hex(config.selectedFontColor) ?? defaultInk;
    if (contrast(bg, ink) < 3) ink = luminance(bg) > 0.4 ? Brand.ink : Colors.white;
    return SiteStyle(bg: bg, ink: ink, dark: luminance(bg) < 0.4, font: config.selectedFont);
  }

  static ThemeData buildFrom(WeddingConfig config) {
    final s = styleFor(config);
    final base = ThemeData(
      useMaterial3: true,
      brightness: s.dark ? Brightness.dark : Brightness.light,
      fontFamily: Brand.sans,
    );
    final text = base.textTheme.apply(bodyColor: s.ink, displayColor: s.ink, fontFamily: Brand.sans);
    TextStyle? heading(TextStyle? t) => t == null ? null : s.display(fontSize: t.fontSize ?? 24);

    return base.copyWith(
      extensions: [s],
      scaffoldBackgroundColor: s.bg,
      canvasColor: s.bg,
      colorScheme: ColorScheme(
        brightness: s.dark ? Brightness.dark : Brightness.light,
        primary: s.ink,
        onPrimary: s.bg,
        secondary: s.ink,
        onSecondary: s.bg,
        surface: s.bg,
        onSurface: s.ink,
        surfaceContainerHighest: Color.alphaBlend(s.card, s.bg),
        outline: s.line,
        outlineVariant: s.line,
        error: Brand.danger,
        onError: Colors.white,
      ),
      textTheme: text.copyWith(
        displayLarge: heading(text.displayLarge),
        displayMedium: heading(text.displayMedium),
        displaySmall: heading(text.displaySmall),
        headlineLarge: heading(text.headlineLarge),
        headlineMedium: heading(text.headlineMedium),
        headlineSmall: heading(text.headlineSmall),
        titleLarge: heading(text.titleLarge),
      ),
      iconTheme: IconThemeData(color: s.ink),
      appBarTheme: AppBarTheme(
        backgroundColor: s.bg,
        foregroundColor: s.ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        titleTextStyle: s.display(fontSize: 22),
        shape: Border(bottom: BorderSide(color: s.line)),
      ),
      cardTheme: CardThemeData(
        color: Color.alphaBlend(s.card, s.bg),
        elevation: 0,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(Brand.cardRadius),
          side: BorderSide(color: s.line),
        ),
      ),
      dividerTheme: DividerThemeData(color: s.line, space: 1),
      // The site's buttons: pills in the text colour on the page colour.
      elevatedButtonTheme: ElevatedButtonThemeData(style: _pill(s.ink, s.bg)),
      filledButtonTheme: FilledButtonThemeData(style: _pill(s.ink, s.bg)),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: s.ink,
          side: BorderSide(color: s.line),
          shape: const StadiumBorder(),
          minimumSize: const Size(64, 44),
          textStyle: const TextStyle(fontFamily: Brand.sans, fontWeight: FontWeight.w500),
        ),
      ),
      textButtonTheme: TextButtonThemeData(style: TextButton.styleFrom(foregroundColor: s.ink)),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: Color.alphaBlend(s.card, s.bg),
        labelStyle: TextStyle(color: s.soft),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(Brand.radius), borderSide: BorderSide(color: s.line)),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Brand.radius), borderSide: BorderSide(color: s.line)),
        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(Brand.radius), borderSide: BorderSide(color: s.ink, width: 1.5)),
      ),
      radioTheme: RadioThemeData(fillColor: WidgetStatePropertyAll(s.ink)),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((st) => st.contains(WidgetState.selected) ? s.ink : Colors.transparent),
        checkColor: WidgetStatePropertyAll(s.bg),
        side: BorderSide(color: s.soft),
      ),
      listTileTheme: ListTileThemeData(iconColor: s.ink, textColor: s.ink),
      progressIndicatorTheme: ProgressIndicatorThemeData(color: s.ink),
      dialogTheme: DialogThemeData(
        backgroundColor: s.bg,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(Brand.cardRadius)),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: s.ink,
        contentTextStyle: TextStyle(color: s.bg, fontFamily: Brand.sans),
        behavior: SnackBarBehavior.floating,
      ),
    );
  }

  static ButtonStyle _pill(Color bg, Color fg) => ElevatedButton.styleFrom(
        backgroundColor: bg,
        foregroundColor: fg,
        disabledBackgroundColor: bg.withValues(alpha: 0.4),
        disabledForegroundColor: fg.withValues(alpha: 0.8),
        elevation: 0,
        shape: const StadiumBorder(),
        minimumSize: const Size(64, 48),
        padding: const EdgeInsets.symmetric(horizontal: 28),
        textStyle: const TextStyle(fontFamily: Brand.sans, fontWeight: FontWeight.w600, fontSize: 15),
      );

  /// Before any wedding is open: WedDesigner's own look.
  static ThemeData defaultTheme() => Brand.theme();
}
