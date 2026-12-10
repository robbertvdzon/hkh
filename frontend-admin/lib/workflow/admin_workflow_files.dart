import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import '../auth/admin_session.dart';
import 'save_file.dart';

/// Een regel van een maplijst die de workflow-app opstuurde.
class ListedEntry {
  const ListedEntry(this.path, this.directory, this.size, this.modified);

  factory ListedEntry.fromJson(Map<String, dynamic> json) => ListedEntry(
    json['path'] as String? ?? '',
    json['directory'] as bool? ?? false,
    (json['size'] as num?)?.toInt(),
    json['modified'] == null
        ? null
        : DateTime.tryParse(json['modified'] as String)?.toLocal(),
  );

  final String path;
  final bool directory;
  final int? size;
  final DateTime? modified;
}

/// Een opgevraagd bestand en wat ermee gebeurd is.
class RequestedFile {
  const RequestedFile(
    this.id,
    this.path,
    this.status,
    this.message,
    this.size,
    this.available,
  );

  factory RequestedFile.fromJson(Map<String, dynamic> json) => RequestedFile(
    (json['id'] as num).toInt(),
    json['path'] as String? ?? '',
    json['status'] as String? ?? '',
    json['message'] as String?,
    (json['size'] as num?)?.toInt(),
    json['available'] as bool? ?? false,
  );

  final int id;
  final String path;
  final String status;
  final String? message;
  final int? size;

  /// Staat de inhoud nog op de server? Na een herstart van de server niet meer.
  final bool available;

  String get name => path.split(RegExp(r'[\\/]')).last;
}

/// Een verzoek aan de workflow-app: de inhoud van een map, of een aantal bestanden.
class FileRequest {
  const FileRequest({
    required this.id,
    required this.createdAt,
    required this.createdBy,
    required this.source,
    required this.list,
    required this.paths,
    required this.recursive,
    required this.reason,
    required this.status,
    required this.picked,
    required this.message,
    required this.truncated,
    required this.entryCount,
    required this.entries,
    required this.files,
  });

  factory FileRequest.fromJson(Map<String, dynamic> json) => FileRequest(
    id: json['id'] as String,
    createdAt: DateTime.parse(json['createdAt'] as String).toLocal(),
    createdBy: json['createdBy'] as String? ?? '',
    source: json['source'] as String? ?? '',
    list: json['kind'] == 'LIST',
    paths: [for (final p in json['paths'] as List<dynamic>? ?? []) p as String],
    recursive: json['recursive'] as bool? ?? false,
    reason: json['reason'] as String?,
    status: json['status'] as String? ?? '',
    picked: json['pickedAt'] != null,
    message: json['message'] as String?,
    truncated: json['truncated'] as bool? ?? false,
    entryCount: (json['entryCount'] as num?)?.toInt() ?? 0,
    entries: json['entries'] == null
        ? null
        : [
            for (final e in json['entries'] as List<dynamic>)
              ListedEntry.fromJson(e as Map<String, dynamic>),
          ],
    files: [
      for (final f in json['files'] as List<dynamic>? ?? [])
        RequestedFile.fromJson(f as Map<String, dynamic>),
    ],
  );

  final String id;
  final DateTime createdAt;
  final String createdBy;
  final String source;
  final bool list;
  final List<String> paths;
  final bool recursive;
  final String? reason;
  final String status;
  final bool picked;
  final String? message;
  final bool truncated;
  final int entryCount;

  /// Alleen gevuld als het verzoek los is opgehaald.
  final List<ListedEntry>? entries;
  final List<RequestedFile> files;

  bool get open => status == 'OPEN';

  String get statusLabel => switch (status) {
    'OPEN' => picked ? 'de app is bezig' : 'wacht op de app',
    'DONE' => 'klaar',
    'FAILED' => 'mislukt',
    _ => status,
  };

  String get title => list
      ? 'Maplijst: ${paths.isEmpty ? 'de mappen waar de app bij mag' : paths.first}${recursive ? ' (met submappen)' : ''}'
      : 'Bestanden: ${paths.length == 1 ? paths.first : '${paths.length} stuks'}';
}

abstract interface class AdminWorkflowFilesSource {
  Future<List<FileRequest>> requests(AdminIdentity identity, {String? source});
  Future<FileRequest> request(AdminIdentity identity, String id);
  Future<FileRequest> create(
    AdminIdentity identity, {
    required String source,
    required bool list,
    required List<String> paths,
    bool recursive,
  });
  Future<void> delete(AdminIdentity identity, String id);
  Future<Uint8List> download(AdminIdentity identity, String id, int fileId);
}

class AdminWorkflowFilesClient implements AdminWorkflowFilesSource {
  AdminWorkflowFilesClient(this.apiBaseUrl, {http.Client? client})
    : _client = client ?? http.Client();

  final String apiBaseUrl;
  final http.Client _client;

  Uri _uri(String path, [Map<String, String>? query]) => Uri.parse(
    '$apiBaseUrl/api/admin/workflow-log/file-requests$path',
  ).replace(queryParameters: query);

  Never _fail(http.Response response, String what) {
    String? detail;
    try {
      final body = jsonDecode(utf8.decode(response.bodyBytes));
      if (body is Map) {
        detail =
            (body['detail'] ?? body['message'] ?? body['error']) as String?;
      }
    } catch (_) {}
    throw StateError(detail ?? '$what mislukt (${response.statusCode})');
  }

  @override
  Future<List<FileRequest>> requests(
    AdminIdentity identity, {
    String? source,
  }) async {
    final response = await _client
        .get(
          _uri('', source == null ? null : {'source': source}),
          headers: identity.requestHeaders,
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode != 200) _fail(response, 'Verzoeken laden');
    return [
      for (final r in jsonDecode(utf8.decode(response.bodyBytes)) as List)
        FileRequest.fromJson(r as Map<String, dynamic>),
    ];
  }

  @override
  Future<FileRequest> request(AdminIdentity identity, String id) async {
    final response = await _client
        .get(_uri('/$id'), headers: identity.requestHeaders)
        .timeout(const Duration(seconds: 20));
    if (response.statusCode != 200) _fail(response, 'Verzoek laden');
    return FileRequest.fromJson(
      jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>,
    );
  }

  @override
  Future<FileRequest> create(
    AdminIdentity identity, {
    required String source,
    required bool list,
    required List<String> paths,
    bool recursive = false,
  }) async {
    final response = await _client
        .post(
          _uri(''),
          headers: {
            ...identity.requestHeaders,
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'source': source,
            'kind': list ? 'LIST' : 'FILES',
            'paths': paths,
            'recursive': recursive,
          }),
        )
        .timeout(const Duration(seconds: 20));
    if (response.statusCode != 201) _fail(response, 'Verzoek plaatsen');
    return FileRequest.fromJson(
      jsonDecode(utf8.decode(response.bodyBytes)) as Map<String, dynamic>,
    );
  }

  @override
  Future<void> delete(AdminIdentity identity, String id) async {
    final response = await _client
        .delete(_uri('/$id'), headers: identity.requestHeaders)
        .timeout(const Duration(seconds: 20));
    if (response.statusCode != 204) _fail(response, 'Verwijderen');
  }

  @override
  Future<Uint8List> download(
    AdminIdentity identity,
    String id,
    int fileId,
  ) async {
    final response = await _client
        .get(_uri('/$id/files/$fileId'), headers: identity.requestHeaders)
        .timeout(const Duration(minutes: 2));
    if (response.statusCode == 410) {
      throw StateError(
        'Het bestand staat niet meer op de server (die is herstart). Vraag het opnieuw op.',
      );
    }
    if (response.statusCode != 200) _fail(response, 'Downloaden');
    return response.bodyBytes;
  }
}

String _size(int? bytes) {
  if (bytes == null) return '';
  if (bytes < 1000) return '$bytes B';
  if (bytes < 1000000) return '${(bytes / 1000).toStringAsFixed(1)} kB';
  return '${(bytes / 1000000).toStringAsFixed(1)} MB';
}

String _two(int n) => n.toString().padLeft(2, '0');
String _time(DateTime? t) => t == null
    ? ''
    : '${_two(t.day)}-${_two(t.month)}-${t.year} ${_two(t.hour)}:${_two(t.minute)}';

String _fileStatus(RequestedFile f) => switch (f.status) {
  'OK' => f.available ? 'aangekomen' : 'aangekomen, niet meer bewaard',
  'WAITING' => 'onderweg',
  'MISSING' => 'bestaat niet',
  'REFUSED' => 'geweigerd door de app',
  'TOO_LARGE' => 'te groot',
  _ => 'mislukt',
};

/// Tabblad Bestanden: een maplijst of bestanden opvragen bij een server met de workflow-app, en wat aankwam downloaden.
class WorkflowFilesPanel extends StatefulWidget {
  const WorkflowFilesPanel({
    required this.identity,
    required this.files,
    required this.source,
    super.key,
  });

  final AdminIdentity identity;
  final AdminWorkflowFilesSource files;

  /// De bron die bovenaan de pagina is gekozen; een verzoek is altijd voor één bron.
  final String? source;

  @override
  State<WorkflowFilesPanel> createState() => _WorkflowFilesPanelState();
}

class _WorkflowFilesPanelState extends State<WorkflowFilesPanel> {
  final _folder = TextEditingController();
  final _paths = TextEditingController();
  bool _recursive = false;
  bool _busy = false;
  String? _error;
  List<FileRequest> _requests = const [];
  final Map<String, FileRequest> _details = {};
  final Map<String, Set<String>> _selected = {};
  String? _expanded;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _load();
    // Een verzoek wordt door de app binnen ongeveer een minuut opgehaald; zolang er iets openstaat, kijken we mee.
    _timer = Timer.periodic(const Duration(seconds: 15), (_) {
      if (_requests.any((r) => r.open)) _load(quiet: true);
    });
  }

  @override
  void didUpdateWidget(WorkflowFilesPanel old) {
    super.didUpdateWidget(old);
    if (old.source != widget.source) _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _folder.dispose();
    _paths.dispose();
    super.dispose();
  }

  Future<void> _load({bool quiet = false}) async {
    try {
      final requests = await widget.files.requests(
        widget.identity,
        source: widget.source,
      );
      final expanded = _expanded;
      FileRequest? detail;
      if (expanded != null && requests.any((r) => r.id == expanded)) {
        detail = await widget.files.request(widget.identity, expanded);
      }
      if (!mounted) return;
      setState(() {
        _requests = requests;
        if (detail != null) _details[detail.id] = detail;
        if (!quiet) _error = null;
      });
    } catch (error) {
      if (!mounted || quiet) return;
      setState(() => _error = _message(error));
    }
  }

  String _message(Object error) =>
      error is StateError ? error.message : 'Dat lukte niet.';

  Future<void> _run(Future<void> Function() action) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      await _load();
    } catch (error) {
      if (mounted) setState(() => _error = _message(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _ask({
    required bool list,
    required List<String> paths,
    bool recursive = false,
  }) => _run(() async {
    final created = await widget.files.create(
      widget.identity,
      source: widget.source!,
      list: list,
      paths: paths,
      recursive: recursive,
    );
    _expanded = created.id;
  });

  Future<void> _toggle(FileRequest request) async {
    if (_expanded == request.id) {
      setState(() => _expanded = null);
      return;
    }
    setState(() => _expanded = request.id);
    await _load(quiet: true);
  }

  Future<void> _download(FileRequest request, RequestedFile file) =>
      _run(() async {
        saveFile(
          file.name,
          await widget.files.download(widget.identity, request.id, file.id),
        );
      });

  Widget _form(ThemeData theme) {
    final source = widget.source;
    if (source == null) {
      return Text(
        'Kies hierboven eerst de bron (de server) waar je iets wilt opvragen.',
        key: const Key('files-choose-source'),
        style: theme.textTheme.bodyMedium,
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Wrap(
          spacing: 12,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            SizedBox(
              width: 460,
              child: TextField(
                key: const Key('files-folder'),
                controller: _folder,
                decoration: const InputDecoration(
                  labelText: 'Map op de server',
                  hintText: 'leeg = de mappen waar de app bij mag',
                  isDense: true,
                  border: OutlineInputBorder(),
                ),
              ),
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Checkbox(
                  value: _recursive,
                  onChanged: (v) => setState(() => _recursive = v ?? false),
                ),
                const Text('met submappen'),
              ],
            ),
            FilledButton(
              key: const Key('files-ask-list'),
              onPressed: _busy
                  ? null
                  : () => _ask(
                      list: true,
                      paths: [
                        if (_folder.text.trim().isNotEmpty) _folder.text.trim(),
                      ],
                      recursive: _recursive,
                    ),
              child: const Text('Maplijst opvragen'),
            ),
          ],
        ),
        const SizedBox(height: 12),
        Wrap(
          spacing: 12,
          runSpacing: 8,
          crossAxisAlignment: WrapCrossAlignment.end,
          children: [
            SizedBox(
              width: 620,
              child: TextField(
                key: const Key('files-paths'),
                controller: _paths,
                minLines: 1,
                maxLines: 5,
                decoration: const InputDecoration(
                  labelText: 'Bestanden (één volledig pad per regel)',
                  isDense: true,
                  border: OutlineInputBorder(),
                ),
              ),
            ),
            OutlinedButton(
              key: const Key('files-ask-files'),
              onPressed: _busy
                  ? null
                  : () {
                      final paths = [
                        for (final line in _paths.text.split('\n'))
                          if (line.trim().isNotEmpty) line.trim(),
                      ];
                      if (paths.isNotEmpty) _ask(list: false, paths: paths);
                    },
              child: const Text('Bestanden opvragen'),
            ),
          ],
        ),
      ],
    );
  }

  Widget _listing(FileRequest request, ThemeData theme) {
    final entries = request.entries ?? const <ListedEntry>[];
    final selected = _selected.putIfAbsent(request.id, () => {});
    if (entries.isEmpty) {
      return Text(request.open ? 'Nog niet binnen.' : 'De map is leeg.');
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (request.truncated)
          Text(
            'De lijst is afgekapt; vraag een map dieper op voor de rest.',
            style: TextStyle(color: Colors.orange.shade800),
          ),
        for (final entry in entries)
          InkWell(
            onTap: entry.directory
                ? (_busy ? null : () => _ask(list: true, paths: [entry.path]))
                : () => setState(
                    () => selected.contains(entry.path)
                        ? selected.remove(entry.path)
                        : selected.add(entry.path),
                  ),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 2),
              child: Row(
                children: [
                  SizedBox(
                    width: 32,
                    child: entry.directory
                        ? const Icon(Icons.folder_outlined, size: 18)
                        : Checkbox(
                            visualDensity: VisualDensity.compact,
                            value: selected.contains(entry.path),
                            onChanged: (v) => setState(
                              () => v == true
                                  ? selected.add(entry.path)
                                  : selected.remove(entry.path),
                            ),
                          ),
                  ),
                  Expanded(
                    child: SelectableText(
                      entry.path,
                      style: const TextStyle(
                        fontFamily: 'monospace',
                        fontSize: 13,
                      ),
                    ),
                  ),
                  SizedBox(
                    width: 90,
                    child: Text(
                      entry.directory ? 'map' : _size(entry.size),
                      textAlign: TextAlign.right,
                    ),
                  ),
                  SizedBox(
                    width: 150,
                    child: Text(
                      _time(entry.modified),
                      textAlign: TextAlign.right,
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 12,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: [
            FilledButton(
              key: Key('files-ask-selected-${request.id}'),
              onPressed: _busy || selected.isEmpty
                  ? null
                  : () => _ask(list: false, paths: selected.toList()..sort()),
              child: Text('${selected.length} aangevinkte bestanden opvragen'),
            ),
            const Text('Klik op een map om de inhoud daarvan op te vragen.'),
          ],
        ),
      ],
    );
  }

  Widget _files(FileRequest request, ThemeData theme) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (final file in request.files)
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 2),
          child: Row(
            children: [
              Expanded(
                child: SelectableText(
                  file.path,
                  style: const TextStyle(fontFamily: 'monospace', fontSize: 13),
                ),
              ),
              SizedBox(
                width: 90,
                child: Text(_size(file.size), textAlign: TextAlign.right),
              ),
              const SizedBox(width: 12),
              SizedBox(
                width: 260,
                child: Text(
                  [
                    _fileStatus(file),
                    if (file.message != null && file.status != 'OK')
                      file.message!,
                  ].join(': '),
                  style: TextStyle(
                    color: file.status == 'OK' || file.status == 'WAITING'
                        ? null
                        : theme.colorScheme.error,
                  ),
                ),
              ),
              SizedBox(
                width: 130,
                child: file.status == 'OK' && file.available
                    ? TextButton.icon(
                        key: Key('files-download-${file.id}'),
                        onPressed: _busy
                            ? null
                            : () => _download(request, file),
                        icon: const Icon(Icons.download, size: 18),
                        label: const Text('Download'),
                      )
                    : null,
              ),
            ],
          ),
        ),
    ],
  );

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      key: const Key('workflow-files-panel'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Voor onderzoek op afstand: vraag de inhoud van een map of een aantal '
          'bestanden op bij een server waar de workflow-app draait. De app kijkt '
          'ongeveer elke minuut of er een verzoek klaarstaat en stuurt alleen uit '
          'zijn eigen mappen (werkmap, back-up, scans en logboek), nooit '
          'instellingen met wachtwoorden. Wat aankomt staat tijdelijk op deze '
          'server: na een herstart is het weg en vraag je het opnieuw op.',
          style: theme.textTheme.bodyMedium,
        ),
        const SizedBox(height: 12),
        _form(theme),
        const SizedBox(height: 12),
        if (_error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Text(
              _error!,
              key: const Key('files-error'),
              style: TextStyle(color: theme.colorScheme.error),
            ),
          ),
        if (_requests.isEmpty) const Text('Nog geen verzoeken.'),
        for (final request in _requests)
          Card(
            key: ValueKey(request.id),
            margin: const EdgeInsets.only(bottom: 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ListTile(
                  dense: true,
                  onTap: () => _toggle(request),
                  title: Text(request.title),
                  subtitle: Text(
                    [
                      _time(request.createdAt),
                      request.source,
                      request.createdBy,
                      if (request.list && !request.open)
                        '${request.entryCount} regels',
                      if (!request.list)
                        '${request.files.where((f) => f.status == 'OK').length} van ${request.files.length} aangekomen',
                      if (request.message != null) request.message!,
                    ].join(' · '),
                  ),
                  trailing: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        request.statusLabel,
                        style: TextStyle(
                          fontWeight: FontWeight.w600,
                          color: switch (request.status) {
                            'FAILED' => theme.colorScheme.error,
                            'DONE' => Colors.green.shade800,
                            _ => Colors.black54,
                          },
                        ),
                      ),
                      IconButton(
                        tooltip: 'Verzoek en bestanden verwijderen',
                        onPressed: _busy
                            ? null
                            : () => _run(
                                () => widget.files.delete(
                                  widget.identity,
                                  request.id,
                                ),
                              ),
                        icon: const Icon(Icons.delete_outline, size: 20),
                      ),
                    ],
                  ),
                ),
                if (_expanded == request.id)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                    child: () {
                      final detail = _details[request.id];
                      if (detail == null) {
                        return const LinearProgressIndicator();
                      }
                      return detail.list
                          ? _listing(detail, theme)
                          : _files(detail, theme);
                    }(),
                  ),
              ],
            ),
          ),
      ],
    );
  }
}
