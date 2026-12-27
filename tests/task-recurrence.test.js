const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const test = require('node:test');
const jquery = require('jquery');
const { JSDOM } = require('jsdom');

const source = path => readFileSync(join(__dirname, '..', 'noscrum', path), 'utf8');

function showcase(t) {
    const { window } = new JSDOM(`
        <div class="containers">
            <div class="task-container" task="1" update_url="/task/1?is_json=True">
                <div class="task-work">
                    <span class="deadline">2026-06-01</span>
                    <div class="recurring recur_color">Recurring</div>
                </div>
            </div>
        </div>`, { runScripts: 'outside-only' });
    t.after(() => window.close());
    const $ = jquery(window);
    $.fn.foundation = $.fn.datepicker = function() { return this; };
    const requests = [];
    $.ajax = options => {
        const response = $.Deferred();
        requests.push({ options, response });
        return response.promise();
    };

    window.eval(source('static/js/app.js'));
    const template = JSDOM.fragment(source('templates/task/list.html'));
    window.eval(template.querySelector('script').textContent);

    // The create form appends this row only after the page handlers have run.
    window.create_task({ id: 2, task: 'New', status: 'To-Do', recurring: false },
        row => $('.containers').append(row));
    return { existing: $('[task="1"]'), added: $('#task_2'), requests };
}

test('a new task can be made recurring and one-time without refreshing', t => {
    const { added, requests } = showcase(t);
    const label = added.find('.recurring');
    for (const recurring of [true, false]) {
        label.trigger('click');
        assert.equal(requests.length, 1);
        const { options, response } = requests.shift();
        assert.equal(options.type, 'POST');
        assert.equal(options.url, '/task/2?is_json=true');
        assert.equal(options.data.recurring, recurring);
        response.resolve({ Success: true });
        assert.equal(label.text(), recurring ? 'Recurring' : 'One-Time');
        assert.equal(label.hasClass('recur_color'), recurring);
        assert.equal(added.find('.deadline').text(), recurring ? 'No End Date Set' : 'No Deadline Set');
    }
});

test('an existing task keeps its deadline when another update is pending', t => {
    const { existing, added, requests } = showcase(t);
    added.find('.recurring').trigger('click');
    existing.find('.recurring').trigger('click');
    assert.equal(requests.length, 2);
    assert.equal(requests[1].options.url, '/task/1?is_json=True');
    assert.equal(requests[1].options.data.recurring, false);
    requests[1].response.resolve({ Success: true });
    requests[0].response.resolve({ Success: true });
    assert.equal(existing.find('.recurring').text(), 'One-Time');
    assert.equal(existing.find('.deadline').text(), '2026-06-01');
    assert.equal(added.find('.recurring').text(), 'Recurring');
    assert.equal(added.find('.deadline').text(), 'No End Date Set');
});
