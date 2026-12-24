// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { isLmuXml, convertLmuXml, suggestClassSuffix } from './resultsConverters';

const XML = `<?xml version="1.0"?><rFactorXML><RaceResults><TrackVenue>Autodromo Nazionale Monza</TrackVenue><TrackCourse>GP</TrackCourse><DateTime>1798000000</DateTime>
<Race>
 <Driver><Name>Mario Rossi</Name><VehicleName>Ferrari 499P</VehicleName><CarClass>Hypercar</CarClass><CarNumber>50</CarNumber><Position>2</Position><ClassPosition>2</ClassPosition><Laps>30</Laps><BestLapTime>95.123</BestLapTime><FinishTime>3000.5</FinishTime><FinishStatus>Finished Normally</FinishStatus></Driver>
 <Driver><Name>Luca Bianchi</Name><VehicleName>Toyota GR010</VehicleName><CarClass>Hypercar</CarClass><CarNumber>7</CarNumber><Position>1</Position><ClassPosition>1</ClassPosition><Laps>30</Laps><BestLapTime>94.9</BestLapTime><FinishTime>2990.1</FinishTime><FinishStatus>Finished Normally</FinishStatus></Driver>
 <Driver><Name>Anna Verdi</Name><VehicleName>BMW M4 GT3</VehicleName><CarClass>GT3</CarClass><CarNumber>31</CarNumber><Position>3</Position><ClassPosition>1</ClassPosition><Laps>12</Laps><BestLapTime>105.2</BestLapTime><FinishTime>0</FinishTime><FinishStatus>DNF</FinishStatus></Driver>
 <Driver><Name>Ugo Neri</Name><VehicleName>BMW M4 GT3</VehicleName><CarClass>GT3</CarClass><Position>4</Position><ClassPosition>2</ClassPosition><Laps>0</Laps><BestLapTime>0</BestLapTime><FinishStatus>None</FinishStatus></Driver>
</Race></RaceResults></rFactorXML>`;

describe('convertLmuXml', () => {
  it('riconosce e converte una gara multiclasse', () => {
    expect(isLmuXml(XML)).toBe(true);
    const { data, info } = convertLmuXml(XML);
    expect(info.session).toBe('race');
    expect(info.track).toContain('Monza');
    const hy = data.find(g => g.carClass === 'Hypercar').result;
    expect(hy.map(r => r.id)).toEqual(['Luca Bianchi', 'Mario Rossi']);
    expect(hy[0]).toMatchObject({ position: 1, bestLap: 94900, totalLaps: 30, dnf: false, dns: false });
    const gt = data.find(g => g.carClass === 'GT3').result;
    expect(gt[0]).toMatchObject({ id: 'Anna Verdi', dnf: true });
    expect(gt[1]).toMatchObject({ id: 'Ugo Neri', dns: true });
  });
});

describe('suggestClassSuffix', () => {
  it('legge il server dal nome file', () => {
    expect(suggestClassSuffix('results_GT3_GOLD_SA.json')).toBe('GOLD');
    expect(suggestClassSuffix('results_GT3_PLA_SB.json')).toBe('PLATINUM');
    expect(suggestClassSuffix('TEAM_race.json')).toBe('');
    expect(suggestClassSuffix('Resultsresults_20261109_214449_race.json')).toBe('');
  });
});
