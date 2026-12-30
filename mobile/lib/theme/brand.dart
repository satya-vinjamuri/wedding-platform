import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

/// WedDesigner's own look, the same as weddesigner.io (web/src/app/globals.css):
/// an ivory canvas, warm ink, blush-rose accents, Playfair headings over Geist
/// text, 12px corners. Used for everything that isn't a couple's own wedding:
/// the entry screens, sign-in, the wedding switcher, people, chats and the
/// builder.
class Brand {
  Brand._();

  static const background = Color(0xFFFBF8F4); // ivory canvas
  static const ink = Color(0xFF1F1A17); // warm ink: text and primary buttons
  static const card = Colors.white;
  static const secondary = Color(0xFFF3EDE6);
  static const muted = Color(0xFFF5F0EA);
  static const mutedInk = Color(0xFF7A6F66);
  static const rose = Color(0xFFBE5375); // the brand colour
  static const roseSoft = Color(0xFFFBECF1);
  static const border = Color(0xFFE9E2DA);
  static const input = Color(0xFFDED5CB);
  static const danger = Color(0xFFC2413A);
  static const success = Color(0xFF2E7D5A);

  static const radius = 12.0;
  static const cardRadius = 16.0;

  /// Body text: Geist, bundled with the app (assets/fonts/geist).
  static const sans = 'Geist';

  /// Headings: Playfair Display, as on the website.
  static TextStyle serif({double? fontSize, FontWeight? fontWeight, Color? color, double? height}) =>
      GoogleFonts.playfairDisplay(fontSize: fontSize, fontWeight: fontWeight, color: color, height: height);

  /// The website's small uppercase labels ("GETTING STARTED").
  static TextStyle eyebrow({Color color = mutedInk}) =>
      TextStyle(fontFamily: sans, fontSize: 11, fontWeight: FontWeight.w600, letterSpacing: 1.6, color: color);

  /// The WedDesigner word mark: "Wed" in ink, "Designer" in rose.
  static Widget wordmark({double fontSize = 28}) => Text.rich(
        TextSpan(children: [
          const TextSpan(text: 'Wed'),
          TextSpan(text: 'Designer', style: TextStyle(color: rose)),
        ]),
        style: serif(fontSize: fontSize, color: ink, fontWeight: FontWeight.w500),
      );

  static ThemeData theme() {
    final base = ThemeData(useMaterial3: true, fontFamily: sans);
    final text = base.textTheme.apply(bodyColor: ink, displayColor: ink, fontFamily: sans);
    TextStyle? heading(TextStyle? s) => s == null ? null : serif(fontSize: s.fontSize, color: ink, fontWeight: FontWeight.w500);
    return base.copyWith(
      scaffoldBackgroundColor: background,
      colorScheme: const ColorScheme.light(
        primary: ink,
        onPrimary: Colors.white,
        secondary: rose,
        onSecondary: Colors.white,
        tertiary: rose,
        surface: card,
        onSurface: ink,
        surfaceContainerHighest: muted,
        outline: input,
        outlineVariant: border,
        error: danger,
      ),
      textTheme: text.copyWith(
        displayLarge: heading(text.displayLarge),
        displayMedium: heading(text.displayMedium),
        displaySmall: heading(text.displaySmall),
        headlineLarge: heading(text.headlineLarge),
        headlineMedium: heading(text.headlineMedium),
        headlineSmall: heading(text.headlineSmall),
      ),
      appBarTheme: AppBarTheme(
        backgroundColor: background,
        foregroundColor: ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: true,
        titleTextStyle: serif(fontSize: 20, color: ink, fontWeight: FontWeight.w500),
        shape: const Border(bottom: BorderSide(color: border)),
      ),
      cardTheme: CardThemeData(
        color: card,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(cardRadius),
          side: const BorderSide(color: border),
        ),
      ),
      dividerTheme: const DividerThemeData(color: border, space: 1),
      elevatedButtonTheme: ElevatedButtonThemeData(style: _filled(ink, Colors.white)),
      filledButtonTheme: FilledButtonThemeData(style: _filled(ink, Colors.white)),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: ink,
          backgroundColor: card,
          minimumSize: const Size(64, 48),
          side: const BorderSide(color: input),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
          textStyle: const TextStyle(fontFamily: sans, fontWeight: FontWeight.w500, fontSize: 15),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          foregroundColor: ink,
          textStyle: const TextStyle(fontFamily: sans, fontWeight: FontWeight.w500, fontSize: 14),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: card,
        labelStyle: const TextStyle(color: mutedInk),
        hintStyle: TextStyle(color: mutedInk.withValues(alpha: 0.7)),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: const BorderSide(color: input)),
        enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: const BorderSide(color: input)),
        focusedBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(radius), borderSide: const BorderSide(color: rose, width: 1.5)),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: SegmentedButton.styleFrom(
          foregroundColor: mutedInk,
          selectedForegroundColor: ink,
          selectedBackgroundColor: card,
          backgroundColor: muted,
          side: const BorderSide(color: border),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
        ),
      ),
      chipTheme: base.chipTheme.copyWith(
        backgroundColor: muted,
        selectedColor: roseSoft,
        side: const BorderSide(color: border),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
      ),
      listTileTheme: const ListTileThemeData(iconColor: mutedInk, textColor: ink),
      progressIndicatorTheme: const ProgressIndicatorThemeData(color: rose),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: ink,
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: card,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(cardRadius)),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: const WidgetStatePropertyAll(Colors.white),
        trackColor: WidgetStateProperty.resolveWith((s) => s.contains(WidgetState.selected) ? rose : input),
        trackOutlineColor: const WidgetStatePropertyAll(Colors.transparent),
      ),
    );
  }

  static ButtonStyle _filled(Color bg, Color fg) => ElevatedButton.styleFrom(
        backgroundColor: bg,
        foregroundColor: fg,
        disabledBackgroundColor: bg.withValues(alpha: 0.4),
        disabledForegroundColor: fg.withValues(alpha: 0.8),
        elevation: 0,
        minimumSize: const Size(64, 48),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(radius)),
        textStyle: const TextStyle(fontFamily: sans, fontWeight: FontWeight.w600, fontSize: 15),
      );
}
