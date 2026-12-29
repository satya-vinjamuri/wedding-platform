/// A single block of the couple's "Our Story" narrative.
/// Maps to entries inside storySections[] in Firestore.
/// Matches the web designer's `StorySection` type (src/types/FormState.ts),
/// minus the transient `File` field which only exists client-side on web
/// before upload.
class StorySection {
  final String title;
  final String paragraph;
  final String imageUrl;

  const StorySection({
    required this.title,
    required this.paragraph,
    required this.imageUrl,
  });

  factory StorySection.empty() =>
      const StorySection(title: '', paragraph: '', imageUrl: '');

  factory StorySection.fromMap(Map<String, dynamic> map) {
    return StorySection(
      title: map['title'] as String? ?? '',
      paragraph: map['paragraph'] as String? ?? '',
      imageUrl: map['imageUrl'] as String? ?? '',
    );
  }

  Map<String, dynamic> toMap() => {
        'title': title,
        'paragraph': paragraph,
        'imageUrl': imageUrl,
      };

  StorySection copyWith({String? title, String? paragraph, String? imageUrl}) {
    return StorySection(
      title: title ?? this.title,
      paragraph: paragraph ?? this.paragraph,
      imageUrl: imageUrl ?? this.imageUrl,
    );
  }
}
