// One-time migration of the editorial content bundled with the Flutter site.
import 'dart:convert';
import 'dart:io';
import '../../frontend/lib/content/content_models.dart';
import '../../frontend/lib/content/generated_content.dart';
import '../../frontend/lib/content/generated_memory.dart';
import '../../frontend/lib/content/site_structure.dart';

Map<String, dynamic> block(ContentBlock value) => switch (value) {
  HeadingBlock() => {'kind': 'heading', 'text': value.text},
  ParagraphBlock() => {
    'kind': value.strong ? 'heading' : 'text',
    'text': value.text,
    'links': [
      for (final link in value.links) {'title': link.text, 'href': link.href},
    ],
  },
  ListBlock() => {
    'kind': 'list',
    'items': value.items,
    'ordered': value.ordered,
  },
  ImageBlock() => {
    'kind': 'image',
    'src': value.src,
    'alt': value.alt,
    'caption': value.caption,
  },
};

void main() {
  final stories = {
    for (final group in storyCategories)
      for (final slug in group.pageSlugs) slug: group.title,
  };
  final records = [
    for (final p in generatedPages)
      {
        'section': stories.containsKey(p.slug) ? 'ontdek' : 'vereniging',
        'slug': p.slug,
        'category': stories[p.slug] ?? '',
        'title': p.title,
        'image': p.image,
        'blocks': [
          ...p.blocks.map(block),
          for (final image in p.gallery) {'kind': 'image', 'src': image},
        ],
      },
    {
      'section': 'nieuws',
      'slug': 'heemskring',
      'title': 'Heemskring',
      'image': heemskringImage,
      'blocks': [
        {'kind': 'text', 'text': heemskringIntro},
      ],
    },
    {
      'section': 'educatie',
      'slug': 'lesbrochure',
      'title': 'Lesaanbod voor scholen',
      'blocks': [
        {
          'kind': 'text',
          'text': educationIntro,
          'links': [
            {
              'title': 'Download de lesbrochure (PDF)',
              'href': educationBrochureUrl,
            },
          ],
        },
      ],
    },
    for (final p in generatedNews)
      {
        'section': 'nieuws',
        'slug': p.slug,
        'title': p.title,
        'date': p.published.toIso8601String(),
        'image': p.image,
        'blocks': p.blocks.map(block).toList(),
      },
    for (final p in generatedActivities)
      {
        'section': 'agenda',
        'slug': p.slug,
        'title': p.title,
        'date': p.start.toIso8601String(),
        'end': p.end?.toIso8601String(),
        'location': p.venueName,
        'image': p.image,
        'blocks': p.blocks.map(block).toList(),
      },
    for (final p in generatedMemoryStories)
      {
        'section': 'geheugen',
        'slug': p.slug,
        'title': p.title,
        'category': p.theme,
        'image': p.image,
        'narrator': p.narrator,
        'area': p.neighbourhood,
        'author': p.author,
        'blocks': [
          for (final text in [...p.intro, ...p.body])
            {'kind': 'text', 'text': text},
          for (final f in p.figures)
            {'kind': 'image', 'src': f.src, 'alt': f.alt, 'caption': f.caption},
        ],
      },
    for (final p in educationItems)
      {
        'section': 'educatie',
        'slug': p.slug,
        'title': p.title,
        'image': p.image,
        'category': p.groups,
        'blocks': [
          for (final text in [
            p.description,
            p.duration,
            p.cost,
            p.organisation,
            ...p.goals,
          ].whereType<String>())
            {'kind': 'text', 'text': text},
        ],
      },
    {
      'section': 'vereniging',
      'slug': 'bestuursleden-hkh',
      'title': 'Het bestuur',
      'blocks': [
        for (final p in generatedBoard) ...[
          {'kind': 'heading', 'text': p.name},
          {'kind': 'text', 'text': p.role},
          if (p.image != null) {'kind': 'image', 'src': p.image, 'alt': p.name},
          {'kind': 'text', 'text': p.bio},
        ],
      ],
    },
    {
      'section': 'nieuws',
      'slug': 'nieuwsbrieven',
      'title': 'Nieuwsbrieven',
      'blocks': [
        for (final p in newsletters)
          {
            'kind': 'text',
            'text': p.description,
            'links': [
              {'title': p.title, 'href': p.pdfUrl},
            ],
          },
      ],
    },
    {
      'section': 'vereniging',
      'slug': 'uitgaven',
      'title': 'Uitgaven',
      'blocks': [
        for (final p in generatedPublications) ...[
          {'kind': 'heading', 'text': p.title},
          {'kind': 'text', 'text': p.description},
          if (p.image != null)
            {'kind': 'image', 'src': p.image, 'alt': p.title},
          if (p.price != null) {'kind': 'text', 'text': 'Prijs: ${p.price}'},
          if (p.memberPrice != null)
            {'kind': 'text', 'text': 'Ledenprijs: ${p.memberPrice}'},
          {'kind': 'text', 'text': p.availability},
        ],
      ],
    },
  ];
  stdout.write(jsonEncode({'photos': homeHeroImages, 'records': records}));
}
