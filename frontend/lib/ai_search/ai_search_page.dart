import '../theme/app_style.dart';
import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import 'answer_html.dart';
import 'answer_share_dialog.dart';
import 'answer_sharing.dart';
import 'ai_disclaimer.dart';
import 'ai_search.dart';
import 'ai_question_card.dart';
import 'answer_pdf_saver.dart';
import 'answer_source_dialog.dart';
import 'answer_sources_page.dart';
import 'research_depth_selector.dart';

class AiSearchPage extends StatefulWidget {
  const AiSearchPage({
    required this.source,
    this.initialQuestion,
    this.initialDepth = AiResearchDepth.fast,
    this.initialSessionId,
    this.title,
    this.overviewTitle = 'Mijn zoekopdrachten',
    this.emptyMessage = 'Je hebt in deze browser nog geen AI-zoekopdrachten.',
    this.introduction,
    this.historyDescription,
    this.embedded = false,
    this.canAsk = true,
    this.readOnlyMessage = 'Je kunt hier meelezen, maar geen vragen stellen.',
    this.pdfSource,
    AnswerPdfSaver? pdfSaver,
    super.key,
  }) : pdfSaver = pdfSaver ?? saveAnswerPdf;

  final AiSearchSource source;
  final String? initialQuestion;

  /// Onderzoeksdiepte waarmee [initialQuestion] wordt gestart en die de keuze vooraf instelt.
  final AiResearchDepth initialDepth;
  final String? initialSessionId;

  /// Titel in de AppBar; standaard 'Onderzoek'.
  final String? title;

  /// Kop boven de lijst met zoekopdrachten.
  final String overviewTitle;

  /// Tekst als er nog geen zoekopdrachten zijn.
  final String emptyMessage;
  final String? historyDescription;

  /// Vervangt de standaardintroductie boven het overzicht.
  final Widget? introduction;

  /// Zonder eigen Scaffold en AppBar, voor gebruik in een tabblad.
  final bool embedded;

  /// Of de gebruiker vragen mag stellen en zoekopdrachten mag verwijderen.
  final bool canAsk;

  /// Melding in plaats van het invoerveld als [canAsk] false is.
  final String readOnlyMessage;

  /// Haalt het geladen antwoord op als PDF; zonder bron is er geen exportactie.
  final AiAnswerPdfSource? pdfSource;

  /// Biedt de PDF aan de gebruiker aan; standaard het platformgedrag, in tests een fake.
  final AnswerPdfSaver pdfSaver;

  @override
  State<AiSearchPage> createState() => _AiSearchPageState();
}

class _AiSearchPageState extends State<AiSearchPage> {
  late final TextEditingController _questionController = TextEditingController(
    text: widget.initialQuestion,
  );
  final ScrollController _scrollController = ScrollController();
  AiSearchSession? _session;
  List<AiSearchSummary>? _searches;
  Timer? _pollTimer;
  bool _submitting = false;
  bool _loadingSearches = false;
  bool _exporting = false;
  String? _error;
  late AiResearchDepth _depth = widget.initialDepth;
  bool _depthSelectable = true;

  @override
  void initState() {
    super.initState();
    _loadOptions();
    final question = widget.initialQuestion?.trim() ?? '';
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (widget.initialSessionId != null) {
        _openSearch(widget.initialSessionId!);
      } else if (question.isNotEmpty) {
        _submit();
      } else {
        _loadSearches(showLoading: true);
        _startOverviewPolling();
      }
    });
  }

  Future<void> _loadOptions() async {
    final options = await widget.source.loadAiSearchOptions();
    if (!mounted) return;
    setState(() {
      _depthSelectable = options.depthSelectable;
      if (!options.depthSelectable) _depth = AiResearchDepth.fast;
    });
  }

  @override
  void didUpdateWidget(covariant AiSearchPage oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.initialSessionId != oldWidget.initialSessionId &&
        widget.initialSessionId != _session?.id) {
      if (widget.initialSessionId case final id?) {
        _openSearch(id);
      } else {
        _showOverview();
      }
    }
  }

  void _syncLocation(String? id) {
    final router = GoRouter.maybeOf(context);
    if (router == null) return;
    final uri = router.routeInformationProvider.value.uri;
    if (uri.path != '/vragen') return;
    final key = widget.embedded ? 'vraag' : 'id';
    final params = Map<String, String>.of(uri.queryParameters)..remove(key);
    if (id != null) params[key] = id;
    final location = uri.replace(queryParameters: params).toString();
    if (location != uri.toString()) router.replace(location);
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _questionController.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final question = _questionController.text.trim();
    if (!widget.canAsk ||
        _session != null ||
        question.length < 3 ||
        _submitting) {
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final session = await widget.source.startAiSearch(
        question,
        depth: _depth,
      );
      if (!mounted) return;
      setState(() {
        _session = session;
        _submitting = false;
        _questionController.clear();
      });
      _syncLocation(session.id);
      _startPolling();
      _scrollToBottom();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = error.toString().replaceFirst('Bad state: ', '');
      });
    }
  }

  /// Een vervolgvraag in hetzelfde gesprek; het eerdere antwoord en zijn bronnen gaan als context mee.
  Future<void> _askFollowUp(String text) async {
    final sessionId = _session?.id;
    final question = text.trim();
    if (!widget.canAsk ||
        sessionId == null ||
        question.length < 3 ||
        _submitting) {
      return;
    }
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final session = await widget.source.askFollowUp(
        sessionId,
        question,
        depth: _depth,
      );
      if (!mounted) return;
      setState(() {
        _session = session;
        _submitting = false;
        _questionController.clear();
      });
      _startPolling();
      _scrollToBottom();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = error.toString().replaceFirst('Bad state: ', '');
      });
    }
  }

  /// Of er nu een vervolgvraag gesteld kan worden: het gesprek loopt niet meer en heeft nog ruimte.
  bool _canFollowUp(AiSearchSession? session) =>
      widget.canAsk &&
      session != null &&
      session.turns.isNotEmpty &&
      !session.turns.any((t) => t.isActive) &&
      session.turns.length < 10;

  void _startPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(const Duration(seconds: 2), (_) => _poll());
    _poll();
  }

  Future<void> _poll() async {
    final sessionId = _session?.id;
    if (sessionId == null) return;
    try {
      final session = await widget.source.loadAiSearch(sessionId);
      if (!mounted || _session?.id != sessionId) return;
      setState(() => _session = session);
      final isActive = session.turns.lastOrNull?.isActive ?? false;
      if (!isActive) {
        _pollTimer?.cancel();
      }
    } catch (_) {
      // Een tijdelijke pollfout beëindigt een lopend onderzoek niet.
    }
  }

  Future<void> _steer(String turnId, {bool? stop, String? hint}) async {
    final sessionId = _session?.id;
    if (sessionId == null) return;
    try {
      final session = await widget.source.steerAiSearch(
        sessionId,
        turnId,
        stop: stop,
        hint: hint,
      );
      if (!mounted || _session?.id != sessionId) return;
      setState(() => _session = session);
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Bad state: ', ''));
    }
  }

  Future<void> _expand(String turnId) async {
    final sessionId = _session?.id;
    if (sessionId == null) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      final session = await widget.source.expandAiSearch(sessionId, turnId);
      if (!mounted) return;
      setState(() => _session = session);
      _startPolling();
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Bad state: ', ''));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  Future<void> _cancel() async {
    final sessionId = _session?.id;
    if (sessionId == null) return;
    final session = await widget.source.cancelAiSearch(sessionId);
    if (!mounted) return;
    _pollTimer?.cancel();
    setState(() => _session = session);
  }

  Future<void> _loadSearches({bool showLoading = false}) async {
    if (showLoading && mounted) setState(() => _loadingSearches = true);
    try {
      final searches = await widget.source.listAiSearches();
      if (!mounted || _session != null) return;
      setState(() {
        _searches = searches;
        _loadingSearches = false;
        _error = null;
      });
    } catch (error) {
      if (!mounted || _session != null) return;
      setState(() {
        _loadingSearches = false;
        _error = error.toString().replaceFirst('Bad state: ', '');
      });
    }
  }

  void _startOverviewPolling() {
    _pollTimer?.cancel();
    _pollTimer = Timer.periodic(
      const Duration(seconds: 5),
      (_) => _loadSearches(),
    );
  }

  Future<void> _showOverview() async {
    _pollTimer?.cancel();
    setState(() {
      _session = null;
      _error = null;
    });
    _questionController.clear();
    _syncLocation(null);
    _scrollToTop();
    await _loadSearches(showLoading: _searches == null);
    if (mounted && _session == null) _startOverviewPolling();
  }

  Future<void> _openSearch(String sessionId) async {
    _pollTimer?.cancel();
    setState(() => _error = null);
    try {
      final session = await widget.source.loadAiSearch(sessionId);
      if (!mounted) return;
      setState(() => _session = session);
      _syncLocation(session.id);
      _scrollToTop();
      if (session.turns.lastOrNull?.isActive ?? false) _startPolling();
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Bad state: ', ''));
      _startOverviewPolling();
    }
  }

  Future<void> _deleteSearch(AiSearchSummary search) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Zoekopdracht verwijderen?'),
        content: Text(
          search.isActive
              ? 'Deze zoekopdracht loopt nog. Het onderzoek wordt gestopt en het resultaat wordt verwijderd.'
              : 'De vraag, het antwoord en de vervolgvragen worden verwijderd.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Annuleren'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Verwijderen'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    try {
      await widget.source.deleteAiSearch(search.id);
      await _loadSearches();
    } catch (error) {
      if (!mounted) return;
      setState(() => _error = error.toString().replaceFirst('Bad state: ', ''));
    }
  }

  Future<void> _exportPdf(String answerId) async {
    final source = widget.pdfSource;
    if (source == null || _exporting) return;
    setState(() => _exporting = true);
    try {
      final bytes = await source.exportAnswerPdf(answerId);
      await widget.pdfSaver(_pdfFileName(answerId), bytes);
      if (!mounted) return;
      setState(() => _exporting = false);
    } catch (_) {
      if (!mounted) return;
      setState(() => _exporting = false);
      // Het antwoord blijft staan; alleen de melding met "Opnieuw" komt erbij.
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: const Text('PDF-export mislukt. Probeer het opnieuw.'),
          action: SnackBarAction(
            label: 'Opnieuw',
            onPressed: () => _exportPdf(answerId),
          ),
        ),
      );
    }
  }

  void _scrollToTop() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _scrollController.hasClients) _scrollController.jumpTo(0);
    });
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_scrollController.hasClients) return;
      _scrollController.animateTo(
        _scrollController.position.maxScrollExtent,
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeOut,
      );
    });
  }

  @override
  Widget build(BuildContext context) {
    final session = _session;
    final body = SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 880),
          child: Column(
            children: [
              if (widget.embedded && session != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(8, 4, 8, 0),
                    child: TextButton.icon(
                      onPressed: _showOverview,
                      icon: const Icon(Icons.arrow_back),
                      label: Text(widget.overviewTitle),
                    ),
                  ),
                ),
              Expanded(
                child: ListView(
                  controller: _scrollController,
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
                  children: [
                    const AiDisclaimer(),
                    const SizedBox(height: 16),
                    if (session == null) ...[
                      if (widget.embedded)
                        widget.introduction ?? const _Introduction()
                      else if (widget.canAsk)
                        AiQuestionCard(
                          controller: _questionController,
                          enabled: !_submitting,
                          onSubmit: _submit,
                          depth: _depth,
                          onDepthChanged: _depthSelectable
                              ? (depth) => setState(() => _depth = depth)
                              : null,
                        ),
                      const SizedBox(height: 24),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              widget.overviewTitle,
                              style: Theme.of(context).textTheme.titleLarge,
                            ),
                          ),
                          if (_loadingSearches)
                            const SizedBox(
                              width: 20,
                              height: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.5,
                              ),
                            )
                          else if (widget.embedded)
                            IconButton(
                              onPressed: () => _loadSearches(showLoading: true),
                              icon: const Icon(Icons.refresh),
                              tooltip: 'Vernieuwen',
                            ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      if (widget.historyDescription != null) ...[
                        Text(
                          widget.historyDescription!,
                          style: Theme.of(context).textTheme.bodyMedium,
                        ),
                        const SizedBox(height: 12),
                      ],
                      if (!_loadingSearches && (_searches?.isEmpty ?? true))
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(18),
                            child: Text(widget.emptyMessage),
                          ),
                        ),
                      for (final search in _searches ?? const []) ...[
                        _SearchSummaryCard(
                          search: search,
                          onOpen: () => _openSearch(search.id),
                          onDelete: widget.canAsk
                              ? () => _deleteSearch(search)
                              : null,
                        ),
                        const SizedBox(height: 8),
                      ],
                    ],
                    if (session != null)
                      for (final turn in session.turns.where(
                        (t) => !t.isExpansion,
                      )) ...[
                        _QuestionCard(question: turn.question),
                        const SizedBox(height: 10),
                        _buildTurnCard(session, turn),
                        if (_canFollowUp(session) &&
                            turn ==
                                session.turns.lastWhere(
                                  (t) => !t.isExpansion,
                                ) &&
                            turn.suggestedFollowUps.isNotEmpty) ...[
                          const SizedBox(height: 10),
                          Wrap(
                            key: const Key('follow-up-suggestions'),
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              for (final suggestion in turn.suggestedFollowUps)
                                ActionChip(
                                  label: Text(suggestion),
                                  onPressed: _submitting
                                      ? null
                                      : turn.method == 'OPENROUTER'
                                      ? () {
                                          _questionController.text = suggestion;
                                        }
                                      : () => _askFollowUp(suggestion),
                                ),
                            ],
                          ),
                        ],
                        const SizedBox(height: 20),
                      ],
                    if (_error != null)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 12),
                        child: Text(
                          _error!,
                          style: TextStyle(
                            color: Theme.of(context).colorScheme.error,
                          ),
                        ),
                      ),
                  ],
                ),
              ),
              if (widget.canAsk && widget.embedded && session == null)
                _QuestionComposer(
                  controller: _questionController,
                  enabled: !_submitting,
                  label: 'Start een nieuwe zoekopdracht',
                  onSubmit: _submit,
                  depth: _depth,
                  onDepthChanged: (depth) => setState(() => _depth = depth),
                  showDepth: _depthSelectable,
                )
              else if (_canFollowUp(session))
                _QuestionComposer(
                  key: const Key('follow-up-composer'),
                  controller: _questionController,
                  enabled: !_submitting,
                  label: session?.turns.last.method == 'OPENROUTER'
                      ? 'Vervolgvraag (telt als gewone vraag)'
                      : 'Stel een vervolgvraag',
                  onSubmit: () => _askFollowUp(_questionController.text),
                  depth: _depth,
                  onDepthChanged: (depth) => setState(() => _depth = depth),
                  // Een vervolgvraag neemt de diepte van het gesprek over; geen keuzemenu.
                  showDepth: false,
                )
              else if (!widget.canAsk)
                Padding(
                  padding: const EdgeInsets.fromLTRB(16, 4, 16, 12),
                  child: Row(
                    children: [
                      const Icon(Icons.lock_outline, size: 18),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          widget.readOnlyMessage,
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
    if (widget.embedded) return body;
    return Scaffold(
      appBar: HkhAppBar(
        context: context,
        title: Text(widget.title ?? 'Onderzoek'),
        onBack: session != null ? _showOverview : null,
        backLabel: 'Terug naar Onderzoek',
        actions: [
          if (session == null)
            IconButton(
              onPressed: () => _loadSearches(showLoading: true),
              icon: const Icon(Icons.refresh),
              tooltip: 'Vernieuwen',
            ),
        ],
      ),
      body: body,
    );
  }

  /// Eén kaart per vraag: het beknopte antwoord en zijn uitwerking (als die er is) samen.
  Widget _buildTurnCard(AiSearchSession session, AiSearchTurn turn) {
    final expansion = session.turns
        .where((t) => t.expandsTurnId == turn.id)
        .lastOrNull;
    final expansionDone = expansion != null && expansion.status == 'SUCCEEDED';
    final expansionBusy = expansion != null && expansion.isActive;
    return _TurnCard(
      turn: turn,
      elapsed: _turnDurationLabel(turn),
      expansion: expansion,
      expansionElapsed: expansion == null
          ? null
          : (expansion.isActive
                ? _turnDurationLabel(expansion)
                : _formatDuration(expansion.durationSeconds)),
      actions: _actionsFor(turn),
      expansionActions: expansionDone ? _actionsFor(expansion) : null,
      exporting: _exporting,
      onCancel: (turn.isActive || expansionBusy) && widget.canAsk
          ? _cancel
          : null,
      onSteer: turn.steerable && widget.canAsk
          ? ({bool? stop, String? hint}) =>
                _steer(turn.id, stop: stop, hint: hint)
          : null,
      onExpand:
          widget.canAsk &&
              turn.status == 'SUCCEEDED' &&
              turn.moreAvailable &&
              !_submitting &&
              !session.turns.any((t) => t.isActive) &&
              (expansion == null ||
                  expansion.status == 'FAILED' ||
                  expansion.status == 'CANCELLED')
          ? () => _expand(turn.id)
          : null,
    );
  }

  _AnswerActions _actionsFor(AiSearchTurn turn) => _AnswerActions(
    onShare: turn.status == 'SUCCEEDED' && shareSourceFor(widget.source) != null
        ? () => showAnswerShareDialog(
            context,
            shareSourceFor(widget.source)!,
            turn,
          )
        : null,
    showPdf:
        widget.pdfSource != null &&
        turn.status == 'SUCCEEDED' &&
        (turn.answerHtml?.isNotEmpty ?? false),
    onPdf: _exporting ? null : () => _exportPdf(turn.id),
  );

  String _turnDurationLabel(AiSearchTurn turn) {
    if (turn.isActive) {
      return 'Al ${_formatDuration(turn.durationSeconds)} bezig';
    }
    final prefix = switch (turn.status) {
      'CANCELLED' => 'Gestopt na',
      'FAILED' => 'Mislukt na',
      _ => 'Afgerond in',
    };
    return '$prefix ${_formatDuration(turn.durationSeconds)}';
  }
}

class _Introduction extends StatelessWidget {
  const _Introduction();

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 24),
    child: Column(
      children: [
        Icon(
          Icons.auto_awesome,
          size: 54,
          color: Theme.of(context).colorScheme.primary,
        ),
        const SizedBox(height: 16),
        Text(
          'Stel een vrije vraag over historisch Heemskerk',
          style: Theme.of(context).textTheme.headlineSmall,
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 10),
        const Text(
          'Iedere vraag wordt een aparte zoekopdracht. De archiefonderzoeker doorzoekt het archief, opent relevante bronnen en maakt een antwoord met controleerbare links en beschikbare afbeeldingen.',
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 14),
        Card(
          color: Theme.of(context).colorScheme.tertiaryContainer,
          child: const Padding(
            padding: EdgeInsets.all(14),
            child: Row(
              children: [
                Icon(Icons.schedule),
                SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Een uitgebreid onderzoek duurt vaak enkele minuten. Je mag deze pagina of tab sluiten: de opdracht blijft in de backend doorlopen en staat later weer in dit overzicht.',
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          'Bijvoorbeeld: Wat is er door de jaren heen gebeurd rond de Kerklaan?',
          style: Theme.of(
            context,
          ).textTheme.bodyMedium?.copyWith(fontStyle: FontStyle.italic),
          textAlign: TextAlign.center,
        ),
      ],
    ),
  );
}

class _SearchSummaryCard extends StatelessWidget {
  const _SearchSummaryCard({
    required this.search,
    required this.onOpen,
    required this.onDelete,
  });

  final AiSearchSummary search;
  final VoidCallback onOpen;
  final VoidCallback? onDelete;

  @override
  Widget build(BuildContext context) {
    final colorScheme = Theme.of(context).colorScheme;
    final statusLabel = switch (search.status) {
      'SUBMITTING' || 'QUEUED' || 'RUNNING' => 'Bezig',
      'SUCCEEDED' => 'Afgerond',
      'CANCELLED' => 'Gestopt',
      _ => 'Mislukt',
    };
    final statusColor = search.isActive
        ? colorScheme.primaryContainer
        : search.status == 'SUCCEEDED'
        ? colorScheme.secondaryContainer
        : colorScheme.errorContainer;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 8, 14),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Icon(
                  search.isActive ? Icons.manage_search : Icons.history,
                  color: colorScheme.primary,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      search.title ?? search.question,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    if (search.title != null) ...[
                      const SizedBox(height: 3),
                      Text(
                        search.question,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Chip(
                          label: Text(statusLabel),
                          backgroundColor: statusColor,
                          visualDensity: VisualDensity.compact,
                        ),
                        Text(_formatDate(search.createdAt)),
                        Text(
                          search.isActive
                              ? '${_formatDuration(search.durationSeconds)} bezig'
                              : 'Duur: ${_formatDuration(search.durationSeconds)}',
                        ),
                        if (search.turnCount > 1)
                          Text('${search.turnCount} vragen'),
                      ],
                    ),
                    if (search.isActive && search.progressMessage != null) ...[
                      const SizedBox(height: 8),
                      Text(
                        '${search.progressMessage}${search.progressPercent == null ? '' : ' · ${search.progressPercent}%'}',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ],
                ),
              ),
              if (onDelete != null)
                IconButton(
                  onPressed: onDelete,
                  icon: const Icon(Icons.delete_outline),
                  tooltip: 'Zoekopdracht verwijderen',
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _QuestionCard extends StatelessWidget {
  const _QuestionCard({required this.question});
  final String question;

  @override
  Widget build(BuildContext context) => Align(
    alignment: Alignment.centerRight,
    child: Card(
      color: Theme.of(context).colorScheme.primaryContainer,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: SelectionArea(
          child: Text(question, style: Theme.of(context).textTheme.bodyLarge),
        ),
      ),
    ),
  );
}

/// Deel-, PDF-acties voor één antwoordversie.
class _AnswerActions {
  const _AnswerActions({this.onShare, this.showPdf = false, this.onPdf});

  final VoidCallback? onShare;
  final bool showPdf;
  final VoidCallback? onPdf;
}

/// Eén kaart per vraag. Een uitwerking vervangt het beknopte antwoord op dezelfde
/// plek; de beknopte versie blijft met één klik terug te halen.
class _TurnCard extends StatefulWidget {
  const _TurnCard({
    required this.turn,
    required this.elapsed,
    required this.onCancel,
    required this.actions,
    this.expansion,
    this.expansionElapsed,
    this.expansionActions,
    this.onSteer,
    this.exporting = false,
    this.onExpand,
  });

  final AiSearchTurn turn;
  final String? elapsed;
  final VoidCallback? onCancel;
  final SteerHandler? onSteer;
  final _AnswerActions actions;

  /// De uitwerkbeurt van dit antwoord, in welke status dan ook; null als die er niet is.
  final AiSearchTurn? expansion;
  final String? expansionElapsed;
  final _AnswerActions? expansionActions;

  /// Start de volledige uitwerking van dit begrensde antwoord; null als dat nu niet kan.
  final VoidCallback? onExpand;
  final bool exporting;

  @override
  State<_TurnCard> createState() => _TurnCardState();
}

class _TurnCardState extends State<_TurnCard> {
  bool _showShort = false;

  AiSearchTurn get turn => widget.turn;

  AiSearchTurn? get _fullVersion {
    final expansion = widget.expansion;
    return expansion != null && expansion.status == 'SUCCEEDED'
        ? expansion
        : null;
  }

  @override
  Widget build(BuildContext context) {
    if (turn.isActive) {
      return _progressCard(context, turn, widget.elapsed);
    }
    if (turn.status != 'SUCCEEDED') {
      return _failedCard(context, turn, widget.elapsed);
    }
    final full = _fullVersion;
    final shown = full != null && !_showShort ? full : turn;
    final actions = shown == turn
        ? widget.actions
        : (widget.expansionActions ?? widget.actions);
    final expansion = widget.expansion;
    return Card(
      child: SelectionArea(
        child: Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (shown.title != null) ...[
                Text(
                  shown.title!,
                  style: Theme.of(context).textTheme.headlineSmall,
                ),
                const SizedBox(height: 12),
              ],
              Row(
                children: [
                  const Icon(Icons.schedule, size: 18),
                  const SizedBox(width: 7),
                  Flexible(
                    child: Text(
                      full == null
                          ? (widget.elapsed ?? '')
                          : '${widget.elapsed ?? ''} + ${widget.expansionElapsed ?? ''}',
                    ),
                  ),
                  if (turn.showsDepth) ...[
                    const SizedBox(width: 12),
                    const Icon(Icons.manage_search, size: 18),
                    const SizedBox(width: 7),
                    Text(turn.depth.label),
                  ],
                ],
              ),
              if (full != null) ...[
                const SizedBox(height: 8),
                Wrap(
                  crossAxisAlignment: WrapCrossAlignment.center,
                  spacing: 7,
                  children: [
                    Icon(
                      _showShort ? Icons.short_text : Icons.article_outlined,
                      size: 18,
                    ),
                    const SizedBox(width: 7),
                    Text(
                      _showShort ? 'Beknopte versie' : 'Volledige versie',
                      key: ValueKey('answer-version-${turn.id}'),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    const SizedBox(width: 12),
                    TextButton(
                      key: ValueKey('answer-version-toggle-${turn.id}'),
                      onPressed: () => setState(() => _showShort = !_showShort),
                      child: Text(
                        _showShort
                            ? 'Volledige versie bekijken'
                            : 'Beknopte versie bekijken',
                      ),
                    ),
                  ],
                ),
              ],
              if (actions.onShare != null || actions.showPdf) ...[
                const SizedBox(height: 12),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (actions.onShare != null)
                      OutlinedButton.icon(
                        onPressed: actions.onShare,
                        icon: const Icon(Icons.share_outlined),
                        label: const Text('Antwoord delen'),
                      ),
                    if (actions.showPdf)
                      OutlinedButton.icon(
                        key: ValueKey('answer-pdf-${shown.id}'),
                        onPressed: actions.onPdf,
                        icon: widget.exporting
                            ? const SizedBox(
                                width: 18,
                                height: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                ),
                              )
                            : const Icon(Icons.picture_as_pdf_outlined),
                        label: Text(
                          widget.exporting ? 'PDF maken…' : 'Download PDF',
                        ),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 14),
              AnswerHtml(shown.answerHtml ?? ''),
              if (full == null && turn.moreAvailable) ...[
                const SizedBox(height: 16),
                _moreBox(context, expansion),
              ],
              if (shown.sourcesHtml?.trim().isNotEmpty ?? false) ...[
                const SizedBox(height: 16),
                AnswerSourcesButton(
                  sourcesHtml: shown.sourcesHtml,
                  sourceCount: shown.sources.length,
                  title: shown.title,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  /// Onder een beknopt antwoord: wat er nog meer is, de uitwerkknop, of de voortgang
  /// van de uitwerking die bezig is.
  Widget _moreBox(BuildContext context, AiSearchTurn? expansion) {
    final summary = turn.moreSummary?.trim();
    final busy = expansion != null && expansion.isActive;
    final failed =
        expansion != null &&
        (expansion.status == 'FAILED' || expansion.status == 'CANCELLED');
    return Container(
      key: ValueKey('answer-more-${turn.id}'),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            turn.method == 'OPENROUTER'
                ? 'Een uitgebreider artikel met een krachtiger model telt als één verdieping.'
                : turn.isShortAnswer
                ? 'Dit is een kort antwoord. U kunt er een artikel over laten '
                      'schrijven uit de volledige archiefstukken'
                      '${(summary?.isNotEmpty ?? false) ? ': $summary' : '.'}'
                : 'Dit is een beknopt antwoord. Er is meer te vertellen'
                      '${(summary?.isNotEmpty ?? false) ? ': $summary' : '.'}',
          ),
          if (busy) ...[
            const SizedBox(height: 10),
            Row(
              key: ValueKey('answer-expanding-${turn.id}'),
              children: [
                const SizedBox(
                  width: 18,
                  height: 18,
                  child: CircularProgressIndicator(strokeWidth: 2),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    '${turn.isShortAnswer ? 'Het artikel' : 'Volledige uitwerking'} wordt geschreven, dit duurt enkele '
                    'minuten'
                    '${expansion.progressMessage == null ? '' : ' · ${expansion.progressMessage}'}'
                    '${widget.expansionElapsed == null ? '' : ' · ${widget.expansionElapsed}'}',
                  ),
                ),
                if (widget.onCancel != null)
                  TextButton.icon(
                    onPressed: widget.onCancel,
                    icon: const Icon(Icons.stop_circle_outlined),
                    label: const Text('Stoppen'),
                  ),
              ],
            ),
            const SizedBox(height: 6),
            LinearProgressIndicator(
              value: expansion.progressPercent == null
                  ? null
                  : expansion.progressPercent! / 100,
            ),
          ] else ...[
            if (failed) ...[
              const SizedBox(height: 6),
              Text(
                expansion.status == 'CANCELLED'
                    ? 'De uitwerking is gestopt.'
                    : (expansion.errorMessage ??
                          'De uitwerking kon niet worden afgerond.'),
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ],
            if (widget.onExpand != null) ...[
              const SizedBox(height: 8),
              FilledButton.tonalIcon(
                key: ValueKey('answer-expand-${turn.id}'),
                onPressed: widget.onExpand,
                icon: const Icon(Icons.unfold_more),
                label: Text(
                  turn.method == 'OPENROUTER'
                      ? 'Verdiep dit onderzoek'
                      : turn.isShortAnswer
                      ? (failed
                            ? 'Opnieuw een artikel schrijven (duurt enkele minuten)'
                            : 'Schrijf hier een artikel over (duurt enkele minuten)')
                      : (failed
                            ? 'Opnieuw volledig uitwerken (duurt enkele minuten)'
                            : 'Volledig uitwerken (duurt enkele minuten)'),
                ),
              ),
            ],
          ],
        ],
      ),
    );
  }

  Widget _progressCard(
    BuildContext context,
    AiSearchTurn turn,
    String? elapsed,
  ) {
    final progress = turn.progressPercent;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const SizedBox(
                  width: 22,
                  height: 22,
                  child: CircularProgressIndicator(strokeWidth: 2.5),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    turn.progressMessage ?? 'Het archiefonderzoek is bezig',
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            LinearProgressIndicator(
              value: progress == null ? null : progress / 100,
            ),
            const SizedBox(height: 8),
            Row(
              children: [
                Expanded(
                  child: Text(
                    '${elapsed ?? ''}${progress == null ? '' : ' · $progress%'}',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ),
                if (widget.onCancel != null)
                  TextButton.icon(
                    onPressed: widget.onCancel,
                    icon: const Icon(Icons.stop_circle_outlined),
                    label: const Text('Stoppen'),
                  ),
              ],
            ),
            if (turn.method == 'OPENROUTER') ...[
              if (turn.liveActivity != null) Text(turn.liveActivity!),
              if (turn.answerHtml != null) AnswerHtml(turn.answerHtml!),
            ],
            if (turn.steps.isNotEmpty) ...[
              const SizedBox(height: 12),
              _ResearchSteps(steps: turn.steps),
            ],
            if (turn.method == 'PIPELINE' && turn.preview != null) ...[
              const SizedBox(height: 12),
              _FirstHits(preview: turn.preview!),
            ],
            if (turn.researchLog.isNotEmpty) ...[
              const SizedBox(height: 12),
              if (turn.method == 'PIPELINE')
                _PreliminaryResult(round: turn.researchLog.last)
              else
                _ResearchLog(rounds: turn.researchLog),
            ],
            if (widget.onSteer != null) ...[
              const SizedBox(height: 12),
              _SteeringPanel(steering: turn.steering, onSteer: widget.onSteer!),
            ],
            const SizedBox(height: 8),
            const Text(
              'Dit kan enkele minuten duren. Je kunt deze pagina sluiten; de zoekopdracht blijft doorlopen en verschijnt bij Mijn zoekopdrachten.',
            ),
          ],
        ),
      ),
    );
  }

  Widget _failedCard(
    BuildContext context,
    AiSearchTurn turn,
    String? elapsed,
  ) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                Icons.error_outline,
                color: Theme.of(context).colorScheme.error,
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  turn.errorMessage ??
                      'Het onderzoek kon niet worden afgerond.',
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(elapsed ?? ''),
        ],
      ),
    ),
  );
}

typedef SteerHandler = Future<void> Function({bool? stop, String? hint});

/// Stand per zoekronde zoals de onderzoeker die meldt: bronnen, bevindingen, volgende sporen.
/// De stappen van een lopend onderzoek: wat al gedaan is met een vinkje, de
/// stap waar de onderzoeker nu mee bezig is vet.
class _ResearchSteps extends StatelessWidget {
  const _ResearchSteps({required this.steps});

  final List<String> steps;

  @override
  Widget build(BuildContext context) => Column(
    key: const Key('research-steps'),
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      for (var index = 0; index < steps.length; index++)
        Padding(
          padding: const EdgeInsets.only(bottom: 4),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2, right: 8),
                child: Icon(
                  index == steps.length - 1
                      ? Icons.arrow_right_alt
                      : Icons.check,
                  size: 18,
                  color: appGreen,
                ),
              ),
              Expanded(
                child: Text(
                  steps[index],
                  style: TextStyle(
                    fontWeight: index == steps.length - 1
                        ? FontWeight.w600
                        : FontWeight.w400,
                    color: index == steps.length - 1 ? null : appMutedText,
                  ),
                ),
              ),
            ],
          ),
        ),
    ],
  );
}

class _ResearchLog extends StatelessWidget {
  const _ResearchLog({required this.rounds});

  final List<AiResearchRound> rounds;

  @override
  Widget build(BuildContext context) => Container(
    key: const Key('research-log'),
    padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
    decoration: BoxDecoration(
      color: appAccentBackground,
      borderRadius: BorderRadius.circular(12),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'Onderzoekslogboek',
          style: Theme.of(
            context,
          ).textTheme.titleSmall?.copyWith(color: appGreen),
        ),
        for (final round in rounds) ...[
          const SizedBox(height: 8),
          Text(
            'Ronde ${round.round} · ${round.sources} ${round.sources == 1 ? 'bron' : 'bronnen'}',
            style: const TextStyle(
              fontWeight: FontWeight.w700,
              color: appGreen,
            ),
          ),
          if (round.found.isNotEmpty) Text(round.found),
          if (round.next.isNotEmpty)
            Text(
              'Volgende: ${round.next.join(', ')}',
              style: const TextStyle(color: appMutedText),
            ),
        ],
      ],
    ),
  );
}

/// Hoe een collectie in de aantallen heet: (enkelvoud, meervoud).
const _collectionNames = <String, (String, String)>{
  'beeldbank': ('foto', "foto's"),
  'artikelen': ('artikel', 'artikelen'),
  'archief': ('document', 'documenten'),
  'transcripties': ('transcriptie', 'transcripties'),
  'library': ('boek of tijdschrift', 'boeken en tijdschriften'),
  'bidprent': ('bidprentje', 'bidprentjes'),
  'objecten': ('voorwerp', 'voorwerpen'),
};

String _countLabel(String collection, int count) {
  final names = _collectionNames[collection];
  final name = names == null ? collection : (count == 1 ? names.$1 : names.$2);
  return '$count $name';
}

IconData _collectionIcon(String collection) => switch (collection) {
  'beeldbank' => Icons.photo_outlined,
  'artikelen' => Icons.article_outlined,
  'archief' => Icons.description_outlined,
  'transcripties' => Icons.notes_outlined,
  'library' => Icons.menu_book_outlined,
  'bidprent' => Icons.sticky_note_2_outlined,
  'objecten' => Icons.inventory_2_outlined,
  _ => Icons.description_outlined,
};

/// Pijplijn: direct na de snelle zoekstap de eerste treffers, nog voordat het model ze heeft beoordeeld.
class _FirstHits extends StatelessWidget {
  const _FirstHits({required this.preview});

  final AiSearchPreview preview;

  String get _countLine {
    final entries = preview.perCollection.entries.toList()
      ..sort((a, b) => b.value.compareTo(a.value));
    final total =
        '${preview.total} ${preview.total == 1 ? 'archiefstuk' : 'archiefstukken'} gevonden';
    if (entries.isEmpty) return '$total.';
    final shown = entries.fold<int>(0, (sum, entry) => sum + entry.value);
    final parts = entries
        .map((entry) => _countLabel(entry.key, entry.value))
        .join(', ');
    return shown >= preview.total
        ? '$total: $parts.'
        : '$total, waaronder $parts.';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Container(
      key: const Key('first-hits'),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: appAccentBackground,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            preview.hits.isEmpty
                ? 'Eerste zoekresultaat'
                : 'Eerste treffers op uw zoekwoorden, nog niet beoordeeld',
            style: theme.textTheme.titleSmall?.copyWith(color: appGreen),
          ),
          const SizedBox(height: 6),
          if (preview.terms.isNotEmpty)
            Text(
              'Gezocht op ${preview.terms.join(', ')}.',
              style: const TextStyle(color: appMutedText, fontSize: 13),
            ),
          Text(_countLine, key: const Key('first-hits-count')),
          for (final hit in preview.hits) ...[
            const SizedBox(height: 6),
            _HitRow(hit: hit),
          ],
        ],
      ),
    );
  }
}

class _HitRow extends StatelessWidget {
  const _HitRow({required this.hit});

  final AiPreviewHit hit;

  @override
  Widget build(BuildContext context) {
    final names = _collectionNames[hit.collection];
    final kind = names?.$1 ?? hit.collection;
    final image = hit.imageUrl;
    return InkWell(
      key: ValueKey('first-hit-${hit.collection}-${hit.ident}'),
      borderRadius: BorderRadius.circular(8),
      onTap: hit.url.isEmpty
          ? null
          : () => showAnswerSource(
              context,
              url: hit.url,
              source: AnswerSourceScope.maybeOf(context),
            ),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 3),
        child: Row(
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(6),
              child: SizedBox.square(
                dimension: 44,
                child: image == null
                    ? ColoredBox(
                        color: Colors.white,
                        child: Icon(
                          _collectionIcon(hit.collection),
                          color: appGreen,
                        ),
                      )
                    : Image.network(
                        image,
                        fit: BoxFit.cover,
                        cacheWidth: 96,
                        errorBuilder: (_, __, ___) => ColoredBox(
                          color: Colors.white,
                          child: Icon(
                            _collectionIcon(hit.collection),
                            color: appGreen,
                          ),
                        ),
                      ),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    hit.title.isEmpty ? 'Zonder titel' : hit.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w600),
                  ),
                  Text(
                    [
                      hit.year == null ? kind : '$kind · ${hit.year}',
                      if (hit.snippet != null && hit.snippet!.isNotEmpty)
                        hit.snippet!,
                    ].join(' · '),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: appMutedText, fontSize: 12),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

/// Pijplijn: na het eerste onderzoek een korte uitkomst, terwijl het volledige antwoord nog wordt geschreven.
class _PreliminaryResult extends StatelessWidget {
  const _PreliminaryResult({required this.round});

  final AiResearchRound round;

  @override
  Widget build(BuildContext context) {
    final found = round.sources > 0;
    return Container(
      key: const Key('preliminary-result'),
      padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
      decoration: BoxDecoration(
        color: appAccentBackground,
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            found
                ? 'Het antwoord komt eraan. Hier alvast een korte uitkomst van een eerste onderzoek:'
                : 'Eerste uitkomst van het onderzoek:',
            style: Theme.of(
              context,
            ).textTheme.titleSmall?.copyWith(color: appGreen),
          ),
          if (round.found.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(round.found),
          ],
          if (found) ...[
            const SizedBox(height: 8),
            Text(
              'Gebaseerd op ${round.sources} ${round.sources == 1 ? 'gevonden archiefstuk' : 'gevonden archiefstukken'}. Het volledige antwoord wordt nog geschreven.',
              style: const TextStyle(color: appMutedText, fontSize: 13),
            ),
          ],
        ],
      ),
    );
  }
}

/// Bijsturen: genoeg gevonden, schrijf nu het antwoord met wat er is.
class _SteeringPanel extends StatefulWidget {
  const _SteeringPanel({required this.steering, required this.onSteer});

  final AiSteering steering;
  final SteerHandler onSteer;

  @override
  State<_SteeringPanel> createState() => _SteeringPanelState();
}

class _SteeringPanelState extends State<_SteeringPanel> {
  bool _busy = false;

  Future<void> _stop() async {
    setState(() => _busy = true);
    try {
      await widget.onSteer(stop: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final steering = widget.steering;
    final status = !steering.stop
        ? null
        : steering.delivered
        ? 'Opgepakt: de onderzoeker schrijft het antwoord.'
        : 'Wordt na deze ronde opgepakt: stoppen en het antwoord schrijven.';
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        FilledButton.tonalIcon(
          key: const Key('steering-stop'),
          onPressed: _busy || steering.stop ? null : _stop,
          icon: const Icon(Icons.edit_note),
          label: const Text('Genoeg gevonden, schrijf het antwoord'),
        ),
        const SizedBox(height: 6),
        Text(
          status ??
              'De onderzoeker kijkt na elke ronde of je genoeg hebt; dan schrijft hij het antwoord met wat hij tot dan toe vond.',
          key: const Key('steering-status'),
          style: status == null
              ? Theme.of(context).textTheme.bodySmall
              : const TextStyle(color: appGreen, fontWeight: FontWeight.w600),
        ),
      ],
    );
  }
}

class _QuestionComposer extends StatelessWidget {
  const _QuestionComposer({
    super.key,
    required this.controller,
    required this.enabled,
    required this.label,
    required this.onSubmit,
    required this.depth,
    required this.onDepthChanged,
    this.showDepth = true,
  });

  final TextEditingController controller;
  final bool enabled;
  final String label;
  final VoidCallback onSubmit;
  final AiResearchDepth depth;
  final ValueChanged<AiResearchDepth> onDepthChanged;

  /// De pijplijn kent geen diepte; dan blijft het keuzemenu weg.
  final bool showDepth;

  @override
  Widget build(BuildContext context) => Material(
    elevation: 8,
    color: Theme.of(context).colorScheme.surface,
    child: Padding(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 16),
      child: LayoutBuilder(
        builder: (context, constraints) => Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: TextField(
                controller: controller,
                enabled: enabled,
                minLines: 1,
                maxLines: 4,
                textInputAction: TextInputAction.send,
                onSubmitted: (_) => onSubmit(),
                decoration: InputDecoration(
                  labelText: label,
                  hintText: 'Wat wil je weten?',
                  border: const OutlineInputBorder(),
                ),
              ),
            ),
            const SizedBox(width: 4),
            if (showDepth) ...[
              ResearchDepthMenuButton(
                value: depth,
                enabled: enabled,
                compact: constraints.maxWidth < 520,
                onChanged: onDepthChanged,
              ),
              const SizedBox(width: 4),
            ],
            IconButton.filled(
              onPressed: enabled ? onSubmit : null,
              icon: const Icon(Icons.arrow_upward),
              tooltip: 'Vraag stellen',
            ),
          ],
        ),
      ),
    ),
  );
}

/// Bestandsnaam `antwoord-<id>.pdf`, ontdaan van tekens die in bestandsnamen
/// ongeldig zijn.
String _pdfFileName(String answerId) =>
    'antwoord-${answerId.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '-')}.pdf';

String _formatDuration(int totalSeconds) {
  final seconds = totalSeconds.clamp(0, 24 * 60 * 60 * 365);
  if (seconds < 60) return '$seconds sec';
  final minutes = seconds ~/ 60;
  final remainingSeconds = seconds % 60;
  if (minutes < 60) {
    return '$minutes min ${remainingSeconds.toString().padLeft(2, '0')} sec';
  }
  final hours = minutes ~/ 60;
  final remainingMinutes = minutes % 60;
  return '$hours uur ${remainingMinutes.toString().padLeft(2, '0')} min';
}

String _formatDate(DateTime value) {
  final local = value.toLocal();
  final now = DateTime.now();
  final sameDay =
      local.year == now.year &&
      local.month == now.month &&
      local.day == now.day;
  final time =
      '${local.hour.toString().padLeft(2, '0')}:${local.minute.toString().padLeft(2, '0')}';
  if (sameDay) return 'Vandaag $time';
  return '${local.day}-${local.month}-${local.year} $time';
}
