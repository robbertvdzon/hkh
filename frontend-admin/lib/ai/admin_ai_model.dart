import 'dart:convert';

import 'package:http/http.dart' as http;

import '../auth/admin_session.dart';

/// Leverancier, model en uitvoeringswijze van de digitale onderzoeker.
class AiExecution {
  const AiExecution({
    required this.vendorId,
    required this.model,
    required this.mode,
    required this.label,
  });

  factory AiExecution.fromJson(Map<String, dynamic> json) => AiExecution(
    vendorId: json['vendorId'] as String? ?? '',
    model: json['model'] as String? ?? '',
    mode: json['mode'] as String? ?? '',
    label: json['label'] as String? ?? '',
  );

  final String vendorId;
  final String model;
  final String mode;
  final String label;

  String get key => '$vendorId|$model|$mode';
}

class AiModelOption {
  const AiModelOption({
    required this.execution,
    required this.available,
    required this.onlineWorkers,
  });

  factory AiModelOption.fromJson(Map<String, dynamic> json) => AiModelOption(
    execution: AiExecution.fromJson(json['execution'] as Map<String, dynamic>),
    available: json['available'] as bool? ?? false,
    onlineWorkers: (json['onlineWorkers'] as num?)?.toInt() ?? 0,
  );

  final AiExecution execution;
  final bool available;
  final int onlineWorkers;
}

/// Rollen waarvoor apart een model te kiezen is.
enum AiRole {
  agent('AGENT', 'Agent', 'Zoekt zelf via de API (methode agent).'),
  extraction(
    'EXTRACTION',
    'Extractie',
    'Maakt de AI-kaarten (samenvatting en trefwoorden); bulkwerk, klein model.',
  ),
  research(
    'RESEARCH',
    'Richten',
    'Beoordeelt alle gevonden kaarten en bepaalt de definitieve zoekopdracht '
        '(methode pijplijn).',
  ),
  writer(
    'WRITER',
    'Schrijven',
    'Schrijft het antwoord uit de volledige teksten van de geselecteerde '
        'records (methode pijplijn).',
  );

  const AiRole(this.apiValue, this.label, this.description);

  final String apiValue;
  final String label;
  final String description;

  static AiRole fromApiValue(String? value) => AiRole.values.firstWhere(
    (role) => role.apiValue == value,
    orElse: () => AiRole.agent,
  );
}

/// Onderzoeksmethode voor nieuwe vragen.
enum AiResearchMethod {
  openRouter(
    'OPENROUTER',
    'OpenRouter',
    'HKH doorzoekt zelf het archief en vraagt de modellen rechtstreeks om antwoorden. Dossiers en capaciteitstests behouden hun bestaande methode.',
  ),
  agent(
    'AGENT',
    'Agent',
    'De agent zoekt zelf via de REST-API, zoals tot nu toe.',
  ),
  pipeline(
    'PIPELINE',
    'Pijplijn',
    'Twee AI-runs: de code zoekt tolerant in de AI-kaarten, het model richt '
        'de zoekopdracht en schrijft uit de volledige teksten.',
  );

  const AiResearchMethod(this.apiValue, this.label, this.description);

  final String apiValue;
  final String label;
  final String description;

  static AiResearchMethod fromApiValue(String? value) =>
      AiResearchMethod.values.firstWhere(
        (method) => method.apiValue == value,
        orElse: () => AiResearchMethod.agent,
      );
}

/// Het huidige model van één rol.
class AiRoleModel {
  const AiRoleModel({
    required this.role,
    required this.current,
    required this.fromSetting,
  });

  factory AiRoleModel.fromJson(Map<String, dynamic> json) => AiRoleModel(
    role: AiRole.fromApiValue(json['role'] as String?),
    current: AiExecution.fromJson(json['current'] as Map<String, dynamic>),
    fromSetting: json['fromSetting'] as bool? ?? false,
  );

  final AiRole role;
  final AiExecution current;
  final bool fromSetting;
}

/// Actieve keuze van een rol plus de catalogus van de runtime, de methode en alle rollen.
class AiModelState {
  const AiModelState({
    required this.current,
    required this.fromSetting,
    required this.updatedAt,
    required this.updatedBy,
    required this.options,
    required this.catalogError,
    this.role = AiRole.agent,
    this.method = AiResearchMethod.agent,
    this.routerReady = false,
    this.routerPolicy,
    this.roles = const [],
    this.writeBudgetChars = 450000,
    this.writeBudgetFromSetting = false,
    this.writeBudgetDefault = 450000,
    this.shortFirst = false,
    this.modelSearches = false,
  });

  factory AiModelState.fromJson(Map<String, dynamic> json) => AiModelState(
    role: AiRole.fromApiValue(json['role'] as String?),
    current: AiExecution.fromJson(json['current'] as Map<String, dynamic>),
    fromSetting: json['fromSetting'] as bool? ?? false,
    updatedAt: json['updatedAt'] == null
        ? null
        : DateTime.tryParse(json['updatedAt'] as String),
    updatedBy: json['updatedBy'] as String?,
    options: (json['options'] as List<dynamic>? ?? const [])
        .map((item) => AiModelOption.fromJson(item as Map<String, dynamic>))
        .toList(growable: false),
    catalogError: json['catalogError'] as String?,
    routerReady: json["routerReady"] == true,
    routerPolicy: json["routerPolicy"] as Map<String, dynamic>?,
    method: AiResearchMethod.fromApiValue(json['method'] as String?),
    roles: (json['roles'] as List<dynamic>? ?? const [])
        .map((item) => AiRoleModel.fromJson(item as Map<String, dynamic>))
        .toList(growable: false),
    writeBudgetChars: (json['writeBudgetChars'] as num?)?.toInt() ?? 450000,
    writeBudgetFromSetting: json['writeBudgetFromSetting'] as bool? ?? false,
    writeBudgetDefault: (json['writeBudgetDefault'] as num?)?.toInt() ?? 450000,
    shortFirst: json['shortFirst'] as bool? ?? false,
    modelSearches: json['modelSearches'] as bool? ?? false,
  );

  final AiRole role;
  final AiExecution current;
  final bool fromSetting;
  final DateTime? updatedAt;
  final String? updatedBy;
  final List<AiModelOption> options;
  final String? catalogError;
  final AiResearchMethod method;
  final bool routerReady;
  final Map<String, dynamic>? routerPolicy;
  final List<AiRoleModel> roles;

  /// Tekstbudget van de schrijver in tekens, of een beheerder het koos, en de
  /// standaard voor het huidige schrijfmodel.
  final int writeBudgetChars;
  final bool writeBudgetFromSetting;
  final int writeBudgetDefault;

  /// De korte stand van de pijplijn: eerst een kort antwoord, het artikel op
  /// verzoek.
  final bool shortFirst;

  /// Binnen de korte stand: het model zoekt zelf in het archief.
  final bool modelSearches;
}

abstract interface class AdminAiModelSource {
  Future<AiModelState> load(AdminIdentity identity, {AiRole role});
  Future<AiModelState> select(
    AdminIdentity identity,
    AiExecution execution, {
    AiRole role,
  });
  Future<AiModelState> reset(AdminIdentity identity, {AiRole role});
  Future<AiModelState> selectMethod(
    AdminIdentity identity,
    AiResearchMethod method,
  );
  Future<AiModelState> selectWriteBudget(AdminIdentity identity, int chars);
  Future<AiModelState> resetWriteBudget(AdminIdentity identity);
  Future<AiModelState> selectShortFirst(AdminIdentity identity, bool enabled);
  Future<AiModelState> selectModelSearches(
    AdminIdentity identity,
    bool enabled,
  );
}

class AdminAiModelClient implements AdminAiModelSource {
  AdminAiModelClient(this.apiBaseUrl, {http.Client? client})
    : _client = client ?? http.Client();

  final String apiBaseUrl;
  final http.Client _client;

  Uri _modelUri(AiRole role) => Uri.parse(
    '$apiBaseUrl/api/admin/ai-search/model',
  ).replace(queryParameters: {'role': role.apiValue});

  Future<AiModelState> saveRouter(
    AdminIdentity identity,
    Map<String, dynamic> policy,
  ) async => _parse(
    await _client
        .put(
          Uri.parse('$apiBaseUrl/api/admin/ai-search/router'),
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode(policy),
        )
        .timeout(const Duration(seconds: 20)),
    'OpenRouter-instellingen opslaan mislukt',
  );

  Uri get _methodUri => Uri.parse('$apiBaseUrl/api/admin/ai-search/method');

  Uri get _writeBudgetUri =>
      Uri.parse('$apiBaseUrl/api/admin/ai-search/write-budget');

  @override
  Future<AiModelState> load(
    AdminIdentity identity, {
    AiRole role = AiRole.agent,
  }) async => _parse(
    await _client
        .get(_modelUri(role), headers: identity.requestHeaders)
        .timeout(const Duration(seconds: 20)),
    'Modelinstelling laden mislukt',
  );

  @override
  Future<AiModelState> select(
    AdminIdentity identity,
    AiExecution execution, {
    AiRole role = AiRole.agent,
  }) async => _parse(
    await _client
        .put(
          _modelUri(role),
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'vendorId': execution.vendorId,
            'model': execution.model,
            'mode': execution.mode,
          }),
        )
        .timeout(const Duration(seconds: 20)),
    'Model kiezen mislukt',
  );

  @override
  Future<AiModelState> reset(
    AdminIdentity identity, {
    AiRole role = AiRole.agent,
  }) async => _parse(
    await _client
        .delete(_modelUri(role), headers: identity.requestHeaders)
        .timeout(const Duration(seconds: 20)),
    'Terugzetten mislukt',
  );

  @override
  Future<AiModelState> selectMethod(
    AdminIdentity identity,
    AiResearchMethod method,
  ) async => _parse(
    await _client
        .put(
          _methodUri,
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode({'method': method.apiValue}),
        )
        .timeout(const Duration(seconds: 20)),
    'Methode kiezen mislukt',
  );

  @override
  Future<AiModelState> selectWriteBudget(
    AdminIdentity identity,
    int chars,
  ) async => _parse(
    await _client
        .put(
          _writeBudgetUri,
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode({'chars': chars}),
        )
        .timeout(const Duration(seconds: 20)),
    'Tekstbudget opslaan mislukt',
  );

  @override
  Future<AiModelState> resetWriteBudget(AdminIdentity identity) async => _parse(
    await _client
        .delete(_writeBudgetUri, headers: identity.requestHeaders)
        .timeout(const Duration(seconds: 20)),
    'Tekstbudget terugzetten mislukt',
  );

  @override
  Future<AiModelState> selectShortFirst(
    AdminIdentity identity,
    bool enabled,
  ) async => _parse(
    await _client
        .put(
          Uri.parse('$apiBaseUrl/api/admin/ai-search/short-first'),
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode({'enabled': enabled}),
        )
        .timeout(const Duration(seconds: 20)),
    'Korte stand wijzigen mislukt',
  );

  @override
  Future<AiModelState> selectModelSearches(
    AdminIdentity identity,
    bool enabled,
  ) async => _parse(
    await _client
        .put(
          Uri.parse('$apiBaseUrl/api/admin/ai-search/model-searches'),
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode({'enabled': enabled}),
        )
        .timeout(const Duration(seconds: 20)),
    'Zoekwijze wijzigen mislukt',
  );

  AiModelState _parse(http.Response response, String failure) {
    if (response.statusCode != 200) {
      String? detail;
      try {
        detail =
            (jsonDecode(response.body) as Map<String, dynamic>)['message']
                as String?;
      } catch (_) {}
      throw StateError(
        '$failure (${response.statusCode})${detail == null ? '' : ': $detail'}',
      );
    }
    return AiModelState.fromJson(
      jsonDecode(response.body) as Map<String, dynamic>,
    );
  }
}
