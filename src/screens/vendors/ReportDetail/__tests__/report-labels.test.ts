
describe('off-site labels (off-site-vending-report AC5)', () => {
  const labels = jest.requireActual('@/utils/report-labels') as typeof import('@/utils/report-labels');
  it('has its own result label, title, icon and badge', () => {
    expect(labels.REPORT_STATUS_CONTENT['off-site']).toEqual({ label: 'Off-site', title: 'Not in designated area', icon: 'location-on', badge: 'warning' });
  });
  it('describes the distance in m or km', () => {
    expect(labels.offSiteText({ distanceM: 506, limitM: 300 })).toBe("506 m from the vendor's pinned location (limit 300 m)");
    expect(labels.offSiteText({ distanceM: 1240, limitM: 300 })).toBe("1.2 km from the vendor's pinned location (limit 300 m)");
  });
});
