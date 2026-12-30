// The two ways in: a guest finds a wedding without an account (by code, or
// by the couple's names like weddesigner.io/search), and the couple log in.
import 'package:flutter_test/flutter_test.dart';

import 'package:flutter_template/screens/find_wedding_screen.dart';

void main() {
  group("finding a wedding by the couple's names", () {
    test('builds the same code as the website (web/src/lib/generateSlug.ts)', () {
      expect(slugFromNames('Priya Shah', 'Arjun Rao', 2027, 6), 'priya-shah-arjun-rao-2027-06');
    });

    test('ignores extra spaces and capitals, as the website does', () {
      expect(slugFromNames('  Priya   Shah ', 'ARJUN rao', 2027, 11), 'priya-shah-arjun-rao-2027-11');
    });
  });
}
