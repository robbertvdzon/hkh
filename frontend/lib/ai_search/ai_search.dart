import 'dart:typed_data';

/// Hoeveel zoekrondes de digitale onderzoeker mag doen. Een ronde zoekt op
/// termen uit de vraag (ronde 1) of op aanknopingspunten uit de vorige ronde.
enum AiResearchDepth {
  fast,
  extended,
  thorough;

  String get apiValue => switch (this) {
    AiResearchDepth.fast => 'FAST',
    AiResearchDepth.extended => 'EXTENDED',
    AiResearchDepth.thorough => 'THOROUGH',
  };

  String get label => switch (this) {
    AiResearchDepth.fast => 'Snel',
    AiResearchDepth.extended => 'Doorzoeken',
    AiResearchDepth.thorough => 'Uitgebreid',
  };

  /// Korte consequentie voor tooltips en pillen.
  String get description => switch (this) {
    AiResearchDepth.fast => '1 zoekronde, antwoord in ca. 2 minuten',
    AiResearchDepth.extended =>
      'Tot 5 zoekrondes, volgt verbanden, 3 tot 5 minuten',
    AiResearchDepth.thorough =>
      'Tot 15 zoekrondes, alles eromheen, 5 tot 10 minuten',
  };

  /// Verwachte duur, als schatting.
  String get duration => switch (this) {
    AiResearchDepth.fast => 'ca. 2 min',
    AiResearchDepth.extended => '3 tot 5 min',
    AiResearchDepth.thorough => '5 tot 10 min',
  };

  /// Eén zin uitleg onder de keuze op de vraagkaart.
  String get explanation => switch (this) {
    AiResearchDepth.fast =>
      '1 zoekronde op de vraag zelf, compact maar volledig antwoord, meestal binnen 2 minuten.',
    AiResearchDepth.extended =>
      'Tot 5 zoekrondes: volgt personen, adressen en gebouwen die opduiken. Meestal 3 tot 5 minuten.',
    AiResearchDepth.thorough =>
      'Tot 15 zoekrondes: alles eromheen, met tijdlijn, verbanden en onzekerheden. Meestal 5 tot 10 minuten.',
  };

  /// Grondigheid van 1 tot 3, voor de balkjes onder de uitleg.
  int get level => index + 1;

  static AiResearchDepth fromApiValue(String? value) => switch (value) {
    'EXTENDED' => AiResearchDepth.extended,
    'THOROUGH' => AiResearchDepth.thorough,
    _ => AiResearchDepth.fast,
  };
}

/// Een vraag met gekozen diepte, zoals de homepage die aan de vragenpagina geeft.
class AiQuestionDraft {
  const AiQuestionDraft(this.question, {this.depth = AiResearchDepth.fast});
  final String question;
  final AiResearchDepth depth;
}

/// Stand na één zoekronde, zoals de digitale onderzoeker die meldt.
class AiResearchRound {
  const AiResearchRound({
    required this.round,
    required this.sources,
    required this.found,
    required this.next,
  });

  factory AiResearchRound.fromJson(Map<String, dynamic> json) =>
      AiResearchRound(
        round: (json['round'] as num?)?.toInt() ?? 0,
        sources: (json['sources'] as num?)?.toInt() ?? 0,
        found: json['found'] as String? ?? '',
        next: (json['next'] as List<dynamic>? ?? const [])
            .map((item) => item.toString())
            .toList(growable: false),
      );

  final int round;
  final int sources;
  final String found;
  final List<String> next;
}

/// Bijsturing door de gebruiker en of de onderzoeker die al heeft opgepakt.
class AiSteering {
  const AiSteering({this.stop = false, this.hint, this.delivered = false});

  factory AiSteering.fromJson(Map<String, dynamic>? json) => json == null
      ? const AiSteering()
      : AiSteering(
          stop: json['stop'] as bool? ?? false,
          hint: json['hint'] as String?,
          delivered: json['delivered'] as bool? ?? false,
        );

  final bool stop;
  final String? hint;
  final bool delivered;

  bool get pending => (stop || (hint?.isNotEmpty ?? false)) && !delivered;
}

class AiSourceRef {
  const AiSourceRef({required this.collection, required this.ident});

  factory AiSourceRef.fromJson(Map<String, dynamic> json) => AiSourceRef(
    collection: json['collection'] as String? ?? '',
    ident: json['ident'] as String? ?? '',
  );

  final String collection;
  final String ident;
}

class AiSearchTurn {
  const AiSearchTurn({
    required this.id,
    required this.turnNumber,
    required this.question,
    required this.status,
    required this.progressPercent,
    required this.progressMessage,
    required this.title,
    required this.answerHtml,
    required this.sources,
    required this.suggestedFollowUps,
    required this.errorMessage,
    required this.createdAt,
    required this.updatedAt,
    required this.completedAt,
    required this.durationSeconds,
    this.depth = AiResearchDepth.fast,
    this.sourcesHtml,
    this.researchLog = const [],
    this.steering = const AiSteering(),
    this.steerable = false,
    this.method = 'AGENT',
    this.liveActivity,
    this.moreAvailable = false,
    this.moreSummary,
    this.expandsTurnId,
    this.preview,
    this.steps = const [],
    this.answerKind,
  });

  factory AiSearchTurn.fromJson(Map<String, dynamic> json) => AiSearchTurn(
    id: json['id'] as String,
    turnNumber: (json['turnNumber'] as num).toInt(),
    question: json['question'] as String,
    status: json['status'] as String,
    progressPercent: (json['progressPercent'] as num?)?.toInt(),
    progressMessage: json['progressMessage'] as String?,
    title: json['title'] as String?,
    answerHtml: json['answerHtml'] as String?,
    sources: (json['sources'] as List<dynamic>? ?? const [])
        .map((item) => AiSourceRef.fromJson(item as Map<String, dynamic>))
        .toList(growable: false),
    suggestedFollowUps:
        (json['suggestedFollowUps'] as List<dynamic>? ?? const [])
            .map((item) => item.toString())
            .toList(growable: false),
    errorMessage: json['errorMessage'] as String?,
    createdAt: DateTime.parse(json['createdAt'] as String),
    updatedAt: DateTime.parse(json['updatedAt'] as String),
    completedAt: json['completedAt'] == null
        ? null
        : DateTime.parse(json['completedAt'] as String),
    durationSeconds: (json['durationSeconds'] as num?)?.toInt() ?? 0,
    depth: AiResearchDepth.fromApiValue(json['depth'] as String?),
    sourcesHtml: json['sourcesHtml'] as String?,
    researchLog: (json['researchLog'] as List<dynamic>? ?? const [])
        .map((item) => AiResearchRound.fromJson(item as Map<String, dynamic>))
        .toList(growable: false),
    steering: AiSteering.fromJson(json['steering'] as Map<String, dynamic>?),
    steerable: json['steerable'] as bool? ?? false,
    method: json['method'] as String? ?? 'AGENT',
    liveActivity: json['liveActivity'] as String?,
    moreAvailable: json['moreAvailable'] as bool? ?? false,
    moreSummary: json['moreSummary'] as String?,
    expandsTurnId: json['expandsTurnId'] as String?,
    preview: json['preview'] == null
        ? null
        : AiSearchPreview.fromJson(json['preview'] as Map<String, dynamic>),
    steps: (json['steps'] as List<dynamic>? ?? const [])
        .map((item) => (item as Map<String, dynamic>)['text'] as String? ?? '')
        .where((text) => text.isNotEmpty)
        .toList(growable: false),
    answerKind: json['answerKind'] as String?,
  );

  final String id;
  final int turnNumber;
  final String question;
  final String status;
  final int? progressPercent;
  final String? progressMessage;
  final String? title;
  final String? answerHtml;
  final List<AiSourceRef> sources;
  final List<String> suggestedFollowUps;
  final String? errorMessage;
  final DateTime createdAt;
  final DateTime updatedAt;
  final DateTime? completedAt;
  final int durationSeconds;
  final AiResearchDepth depth;

  /// Bronnenlijst met beschrijvingen en beelden voor de aparte bronnenpagina;
  /// null bij oudere antwoorden, die de lijst nog in [answerHtml] hebben.
  final String? sourcesHtml;

  /// Stand per zoekronde tijdens het onderzoek (leeg bij Snel of oudere vragen).
  final List<AiResearchRound> researchLog;
  final AiSteering steering;

  /// Of bijsturen nu kan: het onderzoek loopt en heeft meer dan één ronde.
  final bool steerable;

  final String? liveActivity;

  /// AGENT, PIPELINE of OPENROUTER; alleen bij de agent zegt de diepte iets over het onderzoek.
  final String method;

  bool get showsDepth => method == 'AGENT';

  /// De schrijver meldde dat er meer te vertellen is dan dit begrensde antwoord.
  final bool moreAvailable;
  final String? moreSummary;

  /// Als deze beurt een uitwerking is: de beurt waarvan het antwoord de basis was.
  final String? expandsTurnId;

  bool get isExpansion => expandsTurnId != null;

  /// Pijplijn: de eerste treffers, direct na de snelle zoekstap.
  final AiSearchPreview? preview;

  /// Wat de onderzoeker achtereenvolgens deed, in gewone woorden.
  final List<String> steps;

  /// 'short' als dit een kort antwoord is waar nog een artikel bij te maken is.
  final String? answerKind;

  bool get isShortAnswer => answerKind == 'short';

  bool get isActive =>
      const {'SUBMITTING', 'QUEUED', 'RUNNING'}.contains(status);
}

class AiSearchSummary {
  const AiSearchSummary({
    required this.id,
    required this.question,
    required this.title,
    required this.status,
    required this.progressPercent,
    required this.progressMessage,
    required this.turnCount,
    required this.createdAt,
    required this.updatedAt,
    required this.completedAt,
    required this.durationSeconds,
  });

  factory AiSearchSummary.fromJson(Map<String, dynamic> json) =>
      AiSearchSummary(
        id: json['id'] as String,
        question: json['question'] as String,
        title: json['title'] as String?,
        status: json['status'] as String,
        progressPercent: (json['progressPercent'] as num?)?.toInt(),
        progressMessage: json['progressMessage'] as String?,
        turnCount: (json['turnCount'] as num).toInt(),
        createdAt: DateTime.parse(json['createdAt'] as String),
        updatedAt: DateTime.parse(json['updatedAt'] as String),
        completedAt: json['completedAt'] == null
            ? null
            : DateTime.parse(json['completedAt'] as String),
        durationSeconds: (json['durationSeconds'] as num?)?.toInt() ?? 0,
      );

  final String id;
  final String question;
  final String? title;
  final String status;
  final int? progressPercent;
  final String? progressMessage;
  final int turnCount;
  final DateTime createdAt;
  final DateTime updatedAt;
  final DateTime? completedAt;
  final int durationSeconds;

  bool get isActive =>
      const {'SUBMITTING', 'QUEUED', 'RUNNING'}.contains(status);
}

class AiSearchSession {
  const AiSearchSession({required this.id, required this.turns});

  factory AiSearchSession.fromJson(Map<String, dynamic> json) =>
      AiSearchSession(
        id: json['id'] as String,
        turns: (json['turns'] as List<dynamic>? ?? const [])
            .map((item) => AiSearchTurn.fromJson(item as Map<String, dynamic>))
            .toList(growable: false),
      );

  final String id;
  final List<AiSearchTurn> turns;
}

/// Eén van de eerste treffers die getoond worden terwijl het model nog werkt.
class AiPreviewHit {
  const AiPreviewHit({
    required this.collection,
    required this.ident,
    required this.title,
    required this.url,
    this.year,
    this.imageUrl,
    this.snippet,
  });

  factory AiPreviewHit.fromJson(Map<String, dynamic> json) => AiPreviewHit(
    collection: json['collection'] as String? ?? '',
    ident: json['ident'] as String? ?? '',
    title: json['title'] as String? ?? '',
    url: json['url'] as String? ?? '',
    year: (json['year'] as num?)?.toInt(),
    imageUrl: json['imageUrl'] as String?,
    snippet: json['snippet'] as String?,
  );

  final String collection;
  final String ident;
  final String title;
  final String url;
  final int? year;
  final String? imageUrl;

  /// Korte omschrijving; foto's hebben vaak alleen een algemene titel.
  final String? snippet;
}

/// De eerste treffers en de aantallen per collectie, direct na de snelle zoekstap
/// van de pijplijn en nog voordat het model ze heeft beoordeeld.
class AiSearchPreview {
  const AiSearchPreview({
    required this.total,
    required this.perCollection,
    required this.terms,
    required this.hits,
  });

  factory AiSearchPreview.fromJson(Map<String, dynamic> json) {
    final counts = <String, int>{
      for (final entry
          in (json['perCollection'] as Map<String, dynamic>? ?? const {})
              .entries)
        entry.key: (entry.value as num).toInt(),
    };
    return AiSearchPreview(
      total: (json['total'] as num?)?.toInt() ?? 0,
      perCollection: counts,
      terms: (json['terms'] as List<dynamic>? ?? const [])
          .map((item) => item.toString())
          .toList(growable: false),
      hits: (json['hits'] as List<dynamic>? ?? const [])
          .map((item) => AiPreviewHit.fromJson(item as Map<String, dynamic>))
          .toList(growable: false),
    );
  }

  final int total;
  final Map<String, int> perCollection;
  final List<String> terms;
  final List<AiPreviewHit> hits;
}

/// Wat de site vooraf moet weten om een vraag te stellen. Alleen de agent-methode
/// kent een onderzoeksdiepte; de pijplijn werkt altijd in twee AI-runs.
class AiSearchOptions {
  const AiSearchOptions({this.depthSelectable = true, this.method = 'AGENT'});

  factory AiSearchOptions.fromJson(Map<String, dynamic> json) =>
      AiSearchOptions(
        depthSelectable: json['depthSelectable'] as bool? ?? true,
        method: json['method'] as String? ?? 'AGENT',
      );

  final bool depthSelectable;
  final String method;
}

abstract interface class AiSearchSource {
  Future<List<AiSearchSummary>> listAiSearches();

  /// Instellingen voor het vraagformulier; bij een storing gelden de standaarden.
  Future<AiSearchOptions> loadAiSearchOptions();
  Future<AiSearchSession> startAiSearch(
    String question, {
    AiResearchDepth depth = AiResearchDepth.fast,
  });
  Future<AiSearchSession> loadAiSearch(String sessionId);
  Future<AiSearchSession> askFollowUp(
    String sessionId,
    String question, {
    AiResearchDepth depth = AiResearchDepth.fast,
  });
  Future<AiSearchSession> cancelAiSearch(String sessionId);
  Future<void> deleteAiSearch(String sessionId);

  /// Laat een begrensd antwoord volledig uitwerken met dezelfde bronnen.
  Future<AiSearchSession> expandAiSearch(String sessionId, String turnId);

  /// Stuurt een lopend onderzoek bij: stoppen en schrijven, en/of een aanwijzing.
  Future<AiSearchSession> steerAiSearch(
    String sessionId,
    String turnId, {
    bool? stop,
    String? hint,
  });
}

/// Haalt een geslaagd AI-antwoord op als PDF-bytes. Staat los van [AiSearchSource]
/// zodat schermen zonder exportactie ongewijzigd blijven.
abstract interface class AiAnswerPdfSource {
  Future<Uint8List> exportAnswerPdf(String answerId);
}

/// Biedt de geëxporteerde PDF aan de gebruiker aan: downloaden op web,
/// delen/opslaan op Android. Zie `answer_pdf_saver.dart`.
typedef AnswerPdfSaver =
    Future<void> Function(String fileName, Uint8List bytes);

/// Koppelt de anonieme vragen uit deze browser aan de ingelogde gebruiker.
abstract interface class AiSearchAccountSource {
  Future<void> syncAiSearchAccount();
}
