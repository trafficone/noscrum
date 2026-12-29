// npm install --no-save --no-package-lock jquery@3.6.0 jsdom@26
// node --test tests/task-filters.test.js
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {test} = require('node:test');
const {JSDOM} = require('jsdom');
const jquery = require('jquery');

const template = readFileSync('noscrum/templates/task/list.html', 'utf8');

function showcase(t) {
    const header = template.split('{% block content %}')[0];
    const {window} = new JSDOM(header + `
        <div class="task-container"><div><div class="status done"></div></div>
            <div><div><span class="task-deadline">2024-01-01 </span></div></div></div>
        <div class="task-container"><div><div class="status to-do"></div></div>
            <div><div><span class="task-deadline">No Deadline Set</span></div></div></div>
    `, {runScripts: 'outside-only'});
    t.after(() => window.close());
    const $ = jquery(window);
    $.fn.foundation = $.fn.datepicker = function () { return this; };
    $('form').on('submit', event => event.preventDefault());
    window.eval(template.split('{% block jquery %}')[1].split('{% endblock %}')[0]);
    return $;
}

test('status feedback follows submission, not opening or cancelling', t => {
    const $ = showcase(t);
    $('#status_filter_button').click();
    $('#filter_done').prop('checked', false);
    $('#status_filter_reveal button[data-close]').first().click();
    assert.equal($('.task-container.hide').length, 0);
    $('#status_filter_button').click();
    $('#filter_done').prop('checked', false);
    $('#status_filter_submit').click();
    assert.equal($('.task-container.hide').length, 1);
    assert.equal($('#status_filter_button').attr('aria-pressed'), 'true');
    assert.match($('[role=status]').text(), /Status filter applied/);
    assert.equal($('#status_filter_button').attr('title'), 'Status filter active');
    $('#status_filter_button').click();
    $('#filter_done').prop('checked', true);
    $('#status_filter_submit').click();
    assert.equal($('#status_filter_button').attr('aria-pressed'), 'false');
    assert.equal($('#status_filter_button').attr('title'), undefined);
    assert.match($('[role=status]').text(), /cleared/);
});

test('deadline applies the entered range and replaces the status highlight', t => {
    const $ = showcase(t);
    $('#status_filter_button').click();
    $('#filter_todo').prop('checked', false);
    $('#status_filter_submit').click();
    assert.ok($('#status_filter_button').hasClass('success'));
    $('#deadline_filter_button').click();
    $('#filter_deadline_start').val('2024-01-02');
    $('#deadline_filter_submit').click();
    assert.ok($('.done').closest('.task-container').hasClass('hide'));
    assert.equal($('.task-container.hide').length, 1);
    assert.equal($('#status_filter_button').attr('aria-pressed'), 'false');
    assert.ok($('#deadline_filter_button').hasClass('success'));
    assert.match($('[role=status]').text(), /Deadline filter applied/);
    $('#deadline_filter_button').click();
    $('#filter_deadline_start').val('');
    $('#deadline_filter_submit').click();
    assert.equal($('.task-container.hide').length, 0);
    assert.match($('[role=status]').text(), /cleared/);
});

test('Clear Filters resets preset feedback and shows all tasks', t => {
    const $ = showcase(t);
    $('#deadline_filter_button').click();
    $('.next_filter').first().click();
    assert.equal($('#deadline_filter_button').attr('aria-pressed'), 'true');
    $('#clear_filter_button').click();
    assert.equal($('.task-container.hide, button.success, [aria-pressed=true]').length, 0);
    assert.match($('[role=status]').text(), /cleared/);
});

test('the undated option alone activates Deadline and Clear resets the form', t => {
    const $ = showcase(t);
    $('#deadline_filter_button').click();
    $('#filter_undeadlined').prop('checked', true);
    $('#deadline_filter_submit').click();
    assert.ok($('.to-do').closest('.task-container').hasClass('hide'));
    assert.equal($('#deadline_filter_button').attr('aria-pressed'), 'true');
    $('#clear_filter_button').click();
    assert.equal($('#filter_undeadlined').prop('checked'), false);
});
