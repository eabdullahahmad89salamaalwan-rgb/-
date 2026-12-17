self.addEventListener('notificationclick', function (event) {
  event.notification.close();

  const data = event.notification.data || {};
  const action = event.action || '';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          client.focus();
          client.postMessage({
            type: 'PRAYER_NOTIFICATION_CLICK',
            prayerKey: data.prayerKey,
            dateKey: data.dateKey,
            action: action,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        const params = new URLSearchParams();
        if (data.prayerKey) params.set('promptPrayer', data.prayerKey);
        if (data.dateKey) params.set('promptDate', data.dateKey);
        if (action) params.set('promptOption', action);
        return self.clients.openWindow('/?' + params.toString());
      }
    }),
  );
});
