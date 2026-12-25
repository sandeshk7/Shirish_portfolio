/* Start a project: price, contact details and the project form. */
(function () {
  'use strict';

  var Site = window.Site;

  function initContactForm() {
    var form = document.getElementById('contact-form');
    var status = document.getElementById('cf-status');
    var submit = document.getElementById('cf-submit');
    var emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    var urlParams = new URLSearchParams(window.location.search);
    var requestedType = urlParams.get('project_type');
    var requestedService = urlParams.get('service');
    if (requestedType && form.project_type) {
      Array.prototype.forEach.call(form.project_type.options, function (opt) {
        if (opt.value === requestedType || opt.text === requestedType) {
          form.project_type.value = opt.value || opt.text;
        }
      });
    }
    if (requestedService && form.message && !form.message.value) {
      form.message.placeholder = 'Tell me about your ' + requestedService + ' project…';
    }

    function clearInvalid(field) {
      if (field) field.removeAttribute('aria-invalid');
    }

    ['name', 'email', 'project_type', 'message'].forEach(function (fieldName) {
      if (form[fieldName]) {
        form[fieldName].addEventListener('input', function () { clearInvalid(form[fieldName]); });
        form[fieldName].addEventListener('change', function () { clearInvalid(form[fieldName]); });
      }
    });

    form.addEventListener('submit', async function (event) {
      event.preventDefault();
      status.hidden = true;
      status.className = 'form-status';

      var payload = {
        name: form.name.value.trim(),
        email: form.email.value.trim(),
        project_type: form.project_type.value,
        budget: form.budget.value.trim(),
        message: form.message.value.trim()
      };

      var firstInvalid = null;
      if (!payload.name) {
        form.name.setAttribute('aria-invalid', 'true');
        firstInvalid = firstInvalid || form.name;
      }
      if (!payload.email || !emailPattern.test(payload.email)) {
        form.email.setAttribute('aria-invalid', 'true');
        firstInvalid = firstInvalid || form.email;
      }
      if (!payload.project_type) {
        form.project_type.setAttribute('aria-invalid', 'true');
        firstInvalid = firstInvalid || form.project_type;
      }
      if (!payload.message) {
        form.message.setAttribute('aria-invalid', 'true');
        firstInvalid = firstInvalid || form.message;
      }

      if (firstInvalid) {
        status.textContent = !payload.email || !emailPattern.test(payload.email)
          ? (payload.name && payload.project_type && payload.message
            ? 'Please enter a valid email address.'
            : 'Please fill in your name, a valid email address, project type, and message.')
          : 'Please fill in your name, email, project type, and message.';
        status.classList.add('error');
        status.hidden = false;
        firstInvalid.focus();
        return;
      }

      submit.disabled = true;
      submit.textContent = 'Sending…';
      try {
        var data = await Site.api('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        status.textContent = data.message || 'Your message has been saved.';
        status.classList.add('ok');
        status.hidden = false;
        form.reset();
      } catch (err) {
        status.textContent = err.message;
        status.classList.add('error');
        status.hidden = false;
      } finally {
        submit.disabled = false;
        submit.textContent = 'Send message';
      }
    });
  }

  Site.ready.then(function (settings) {
    if (settings.contact_intro) document.getElementById('contact-sub').textContent = settings.contact_intro;
    document.getElementById('start-availability').textContent =
      Site.isTruthy(settings.available_for_freelance) && settings.availability_text ? settings.availability_text : 'Contact';
    Site.renderContactList(settings);
    initContactForm();
  });
})();
