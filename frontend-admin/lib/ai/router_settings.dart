import 'dart:convert';
import 'package:flutter/material.dart';

class RouterSettings extends StatefulWidget {
  const RouterSettings({
    super.key,
    required this.policy,
    required this.saving,
    required this.save,
  });
  final Map<String, dynamic> policy;
  final bool saving;
  final ValueChanged<Map<String, dynamic>> save;

  @override
  State<RouterSettings> createState() => _RouterSettingsState();
}

class _RouterSettingsState extends State<RouterSettings> {
  final form = GlobalKey<FormState>();
  late final values =
      jsonDecode(jsonEncode(widget.policy)) as Map<String, dynamic>;
  static const labels = {
    'weeklyUsd': 'Weekbudget in dollars incl. 5,5% toeslag',
    'monthlyUsd': 'Maandbudget in dollars voor AI-verbruik',
    'ordinary': 'Gewone vragen per persoon per dag',
    'budget': 'Budgetvragen per persoon per dag',
    'free': 'Gratis vragen per persoon per dag',
    'deepening': 'Verdiepingen per persoon per dag',
    'dailyLimit': 'Na dit aantal vragen per dag overschakelen op Budget',
    'weeklyOrdinary': 'Gewone vragen per week voor iedereen samen',
    'weeklyBudget': 'Budgetvragen per week voor iedereen samen',
    'weeklyDeepening': 'Verdiepingen per week voor iedereen samen',
    'dailyFree': 'Gratis vragen per dag voor iedereen samen',
    'weekLimit': 'Alle aanvragen samen per week',
  };
  static const roles = {
    'quick': 'Kort antwoord en vervolgvragen',
    'plan': 'Zoekplan',
    'researcher': 'Onderzoekers',
    'writer': 'Artikel',
    'audit': 'Broncontrole',
    'verify': 'Correcties',
  };
  Widget field(Map<String, dynamic> group, String key, String label) {
    final initial = group[key];
    return TextFormField(
      initialValue: initial.toString(),
      enabled: !widget.saving,
      decoration: InputDecoration(labelText: label),
      validator: (input) {
        final s = (input ?? '').trim();
        if (initial is String) {
          return RegExp(r'^[a-zA-Z0-9._-]+/[a-zA-Z0-9._:-]+$').hasMatch(s)
              ? null
              : 'Gebruik leverancier/model';
        }
        final amount = key.endsWith('Usd');
        final value = amount
            ? double.tryParse(s.replaceAll(',', '.'))
            : int.tryParse(s);
        return value != null && value >= 0 && value <= (amount ? 10000 : 100000)
            ? null
            : 'Controleer dit bedrag of aantal';
      },
      onSaved: (input) => group[key] = initial is String
          ? input!.trim()
          : num.parse(input!.replaceAll(',', '.')),
    );
  }

  @override
  Widget build(BuildContext context) => ExpansionTile(
    title: const Text('OpenRouter · modellen en limieten'),
    subtitle: Text(
      'Week \$${values["weeklyUsd"]} · maand \$${values["monthlyUsd"]}',
    ),
    children: [
      Form(
        key: form,
        child: Column(
          children: [
            for (final entry in labels.entries)
              field(values, entry.key, entry.value),
            const SizedBox(height: 12),
            const Text(
              'De gratis variant gebruikt uitsluitend het gratis model. Voor betaalde modellen gelden ook de prijsgrenzen van de server.',
            ),
            for (final group
                in (values['models'] as Map<String, dynamic>).values) ...[
              const SizedBox(height: 16),
              Text(
                group['label'] as String,
                style: Theme.of(context).textTheme.titleMedium,
              ),
              for (final role in roles.entries)
                field(group as Map<String, dynamic>, role.key, role.value),
            ],
            const SizedBox(height: 12),
            FilledButton(
              onPressed: widget.saving
                  ? null
                  : () {
                      if (form.currentState!.validate()) {
                        form.currentState!.save();
                        widget.save(values);
                      }
                    },
              child: const Text('OpenRouter-instellingen opslaan'),
            ),
          ],
        ),
      ),
    ],
  );
}
