import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:hkh_admin/auth/admin_session.dart';
import 'package:hkh_admin/workflow/admin_workflow_files.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class _FakeFiles implements AdminWorkflowFilesSource {
  final created = <Map<String, Object?>>[];
  final downloaded = <int>[];
  var requestsList = <FileRequest>[];
  final details = <String, FileRequest>{};

  @override
  Future<FileRequest> create(
    AdminIdentity identity, {
    required String source,
    required bool list,
    required List<String> paths,
    bool recursive = false,
  }) async {
    created.add({
      'source': source,
      'list': list,
      'paths': paths,
      'recursive': recursive,
    });
    return requestsList.first;
  }

  @override
  Future<void> delete(AdminIdentity identity, String id) async {}

  @override
  Future<Uint8List> download(
    AdminIdentity identity,
    String id,
    int fileId,
  ) async {
    downloaded.add(fileId);
    return Uint8List.fromList([1, 2, 3]);
  }

  @override
  Future<FileRequest> request(AdminIdentity identity, String id) async =>
      details[id]!;

  @override
  Future<List<FileRequest>> requests(
    AdminIdentity identity, {
    String? source,
  }) async => requestsList;
}

FileRequest _request(Map<String, dynamic> extra) => FileRequest.fromJson({
  'id': 'r1',
  'createdAt': '2026-12-10T10:00:00Z',
  'createdBy': 'beheer@example.org',
  'source': 'HKH-SERVER',
  'kind': 'LIST',
  'paths': [r'C:\zcbs\werkmap'],
  'recursive': false,
  'status': 'DONE',
  'pickedAt': '2026-12-10T10:01:00Z',
  'truncated': false,
  'entryCount': 2,
  'files': [],
  ...extra,
});

Future<void> _pump(WidgetTester tester, _FakeFiles files, String? source) =>
    tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: WorkflowFilesPanel(
              identity: const AdminIdentity('beheer@example.org'),
              files: files,
              source: source,
            ),
          ),
        ),
      ),
    );

void main() {
  testWidgets('zonder bron vraagt het tabblad eerst om een bron', (
    tester,
  ) async {
    await _pump(tester, _FakeFiles(), null);
    await tester.pump();
    expect(find.byKey(const Key('files-choose-source')), findsOneWidget);
    expect(find.byKey(const Key('files-ask-list')), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('een maplijst opvragen, bestanden aanvinken en die opvragen', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1600, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final files = _FakeFiles()
      ..requestsList = [_request({})]
      ..details['r1'] = _request({
        'entries': [
          {'path': r'C:\zcbs\werkmap\Carla', 'directory': true},
          {
            'path': r'C:\zcbs\werkmap\12050.jpg',
            'directory': false,
            'size': 7673,
            'modified': '2026-12-09T20:40:00Z',
          },
        ],
      });
    await _pump(tester, files, 'HKH-SERVER');
    await tester.pump();

    await tester.enterText(
      find.byKey(const Key('files-folder')),
      r'C:\zcbs\werkmap',
    );
    await tester.tap(find.byKey(const Key('files-ask-list')));
    await tester.pump();
    await tester.pump();
    expect(files.created.single, {
      'source': 'HKH-SERVER',
      'list': true,
      'paths': [r'C:\zcbs\werkmap'],
      'recursive': false,
    });

    // Het nieuwe verzoek staat open; de lijst toont map en bestand.
    expect(find.text('klaar'), findsOneWidget);
    expect(find.text(r'C:\zcbs\werkmap\12050.jpg'), findsOneWidget);
    expect(find.text('7.7 kB'), findsOneWidget);
    await tester.tap(find.byType(Checkbox).last);
    await tester.pump();
    await tester.tap(find.byKey(const Key('files-ask-selected-r1')));
    await tester.pump();
    await tester.pump();
    expect(files.created.last, {
      'source': 'HKH-SERVER',
      'list': false,
      'paths': [r'C:\zcbs\werkmap\12050.jpg'],
      'recursive': false,
    });
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('een aangekomen bestand is te downloaden, een verlopen niet', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(1600, 1200);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final request = _request({
      'kind': 'FILES',
      'paths': [r'C:\a\12050.jpg', r'C:\a\oud.jpg', r'C:\a\weg.jpg'],
      'files': [
        {
          'id': 5,
          'path': r'C:\a\12050.jpg',
          'status': 'OK',
          'size': 7673,
          'available': true,
        },
        {
          'id': 6,
          'path': r'C:\a\oud.jpg',
          'status': 'OK',
          'size': 10,
          'available': false,
        },
        {
          'id': 7,
          'path': r'C:\a\weg.jpg',
          'status': 'MISSING',
          'message': 'Bestaat niet',
          'available': false,
        },
      ],
    });
    final files = _FakeFiles()
      ..requestsList = [request]
      ..details['r1'] = request;
    await _pump(tester, files, 'HKH-SERVER');
    await tester.pump();
    await tester.tap(find.textContaining('Bestanden: 3 stuks'));
    await tester.pump();
    await tester.pump();

    expect(find.textContaining('1 van 3'), findsNothing);
    expect(find.textContaining('2 van 3 aangekomen'), findsOneWidget);
    expect(find.text('aangekomen, niet meer bewaard'), findsOneWidget);
    expect(find.text('bestaat niet: Bestaat niet'), findsOneWidget);
    expect(find.byKey(const Key('files-download-6')), findsNothing);
    await tester.tap(find.byKey(const Key('files-download-5')));
    await tester.pump();
    await tester.pump();
    expect(files.downloaded, [5]);
    await tester.pumpWidget(const SizedBox());
  });

  test('de client plaatst een verzoek en meldt een verlopen bestand', () async {
    final seen = <http.Request>[];
    final client = AdminWorkflowFilesClient(
      'https://admin.example',
      client: MockClient((request) async {
        seen.add(request);
        if (request.method == 'POST') {
          return http.Response(
            jsonEncode({
              'id': 'r9',
              'createdAt': '2026-12-10T10:00:00Z',
              'kind': 'FILES',
              'paths': ['a'],
              'status': 'OPEN',
              'files': [],
            }),
            201,
          );
        }
        return http.Response('', 410);
      }),
    );
    const identity = AdminIdentity(
      'b@example.org',
      requestHeaders: {'Authorization': 'Bearer t'},
    );
    final created = await client.create(
      identity,
      source: 'HKH-SERVER',
      list: false,
      paths: ['a'],
    );
    expect(created.id, 'r9');
    expect(created.statusLabel, 'wacht op de app');
    expect(
      seen.single.url.toString(),
      'https://admin.example/api/admin/workflow-log/file-requests',
    );
    expect(seen.single.headers['Authorization'], 'Bearer t');
    expect(jsonDecode(seen.single.body)['kind'], 'FILES');
    await expectLater(
      client.download(identity, 'r9', 3),
      throwsA(
        isA<StateError>().having(
          (e) => e.message,
          'message',
          contains('niet meer op de server'),
        ),
      ),
    );
  });
}
