// Generador de Carta Responsiva Oficial Firmada en PDF (vía impresión limpia)
// Mantiene el texto legal exacto de ESFER Salesianos y la Congregación Salesiana.

function esc(s = '') {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildLegalClauseText(permit, settings = {}) {
  const prep = settings.prepDatesText || permit.prepDatesText || 'días de preparación';
  const evDates = settings.eventDatesText || permit.eventDatesText || 'fechas programadas';
  const eventName = settings.eventTitle || permit.eventTitle || 'Actividad Pastoral';

  if (permit.templateType === 'retiro' || settings.templateType === 'retiro') {
    const loc = settings.locationText || permit.locationText || 'la sede asignada';
    const sched = settings.scheduleText || permit.scheduleText || '';
    const isAdult = permit.participantType === 'adult';
    const hasBusOption = settings.askTransportOption === true || permit.retiroTransport === 'bus_esfer';
    const transportPhrase = hasBusOption
      ? permit.retiroTransport === 'parents'
        ? isAdult
          ? ', trasladándome por cuenta propia a la sede'
          : ', trasladándose por cuenta propia (llevado y recogido por sus padres o personas autorizadas)'
        : ', haciendo uso del transporte proporcionado por ESFER Salesianos'
      : '';
    const imgClause =
      settings.askImageConsent === false
        ? ''
        : permit.imageConsent === false
          ? isAdult
            ? ' NO autorizo el uso de fotografías o videos donde aparezca mi imagen en medios institucionales.'
            : ' NO autorizamos el uso de fotografías o videos donde aparezca nuestro(a) hijo(a) en medios institucionales.'
          : isAdult
            ? ' Asimismo, autorizo el uso de fotografías y videos tomados durante la experiencia exclusivamente con fines pastorales, educativos e institucionales de ESFER Salesianos.'
            : ' Asimismo, autorizamos el uso de fotografías y videos tomados durante la experiencia exclusivamente con fines pastorales, educativos e institucionales de ESFER Salesianos.';
    if (isAdult) {
      return `A través de la siguiente carta responsiva, Yo, ${permit.studentName || '________________________'}, de ${permit.studentAge || '__'} años de edad (mayor de edad${permit.participantProfile ? ` · ${permit.participantProfile}` : ''}), manifiesto libremente mi deseo de participar en la experiencia "${eventName}", a realizarse el ${evDates} en ${loc}${sched ? ` (${sched})` : ''}${transportPhrase}, comprometiéndome a respetar los horarios, disposiciones y reglamentos que marquen las autoridades de ESFER Salesianos.${imgClause}`;
    }
    const isEsferPlantel = ['Cordilleras', 'Kennedy', 'Glandorff'].includes(permit.plantel);
    const originPhrase = isEsferPlantel
      ? `del grupo ${permit.gradeGroup || '____'} del plantel ${permit.plantel}`
      : `perteneciente a ${permit.plantel || 'la comunidad'}`;
    return `A través de la siguiente carta responsiva, Nosotros (yo) ${permit.parentName || '________________________'}, padre(s) o tutor(es) de ${permit.studentName || '________________________'} de ${permit.studentAge || '__'} años, ${originPhrase}, autorizamos que nuestro(a) hijo(a) participe en la experiencia "${eventName}", a realizarse el ${evDates} en ${loc}${sched ? ` (${sched})` : ''}${transportPhrase}, comprometiéndonos a respetar los horarios de entrada, salida y disposiciones que marquen las autoridades de ESFER Salesianos.${imgClause}`;
  }

  const permDates = Array.isArray(permit.permanenceDates) ? permit.permanenceDates.filter(Boolean) : [];
  const permanenceClause =
    permDates.length > 0
      ? ` Asimismo, autorizamos expresamente su permanencia vespertina en el plantel Cordilleras ÚNICAMENTE los días: ${permDates.join(' y ')}${permit.permanenceReturnPlan ? `, indicando que al finalizar se retirará / regresará de la siguiente manera: ${permit.permanenceReturnPlan}` : ''}.`
      : ' Asimismo, manifestamos que NO autorizamos permanencia vespertina fuera del horario matutino establecido (ni ausencia en el autobús escolar de regreso de las 2:15 pm, en su caso).';

  if (permit.mode === 'own_car') {
    return `A través de la siguiente carta responsiva, Nosotros (yo) ${permit.parentName || '________________________'}, padre(s) o tutor(es) de ${permit.studentName || '________________________'} de ${permit.studentAge || '__'} años, del grupo ${permit.gradeGroup || '____'} del plantel ${permit.plantel || '________'}, autorizamos que nuestro(a) hijo(a) se traslade al plantel de Cordilleras los días de preparación (${prep}), así como los días de ${eventName} (${evDates}), en su automóvil propio con placas ${(permit.plate || '________').toUpperCase()}${permit.carModelColor ? ` (${permit.carModelColor})` : ''}, comprometiéndonos a respetar los horarios de entrada y salida que marquen las autoridades de la institución ESFER Salesianos.${permanenceClause}`;
  }
  if (permit.mode === 'peer_car') {
    return `A través de la siguiente carta responsiva, Nosotros (yo) ${permit.parentName || '________________________'}, padre(s) o tutor(es) de ${permit.studentName || '________________________'} de ${permit.studentAge || '__'} años, del grupo ${permit.gradeGroup || '____'} del plantel ${permit.plantel || '________'}, autorizamos que nuestro(a) hijo(a) se traslade al plantel de Cordilleras los días de preparación (${prep}), así como los días de ${eventName} (${evDates}), en el automóvil de su compañero(a) ${permit.driverName || '________________________'} con placas ${(permit.plate || '________').toUpperCase()}, comprometiéndonos a respetar los horarios de entrada y salida que marquen las autoridades de la institución ESFER Salesianos.${permanenceClause}`;
  }
  return `A través de la siguiente carta responsiva, Nosotros (yo) ${permit.parentName || '________________________'}, padre(s) o tutor(es) de ${permit.studentName || '________________________'} de ${permit.studentAge || '__'} años, del grupo ${permit.gradeGroup || '____'} del plantel ${permit.plantel || '________'}, autorizamos que nuestro(a) hijo(a) se traslade al plantel de Cordilleras los días de preparación (${prep}), así como los días de ${eventName} (${evDates}), en el transporte proporcionado por la escuela, comprometiéndonos a respetar los horarios de entrada y salida que marquen las autoridades de la institución ESFER Salesianos.${permanenceClause}`;
}

export function openSignedTransportLetterPrint(permit, settings = {}) {
  if (!permit) return;
  const origin = window.location.origin;
  const isRetiro = permit.templateType === 'retiro' || settings.templateType === 'retiro';
  const title = isRetiro
    ? `Carta Responsiva · ${permit.eventTitle || settings.eventTitle || 'Experiencia Pastoral'}`
    : permit.mode === 'own_car'
      ? 'Permiso de traslado en Auto Propio'
      : permit.mode === 'peer_car'
        ? 'Permiso de traslado en Auto de Compañero'
        : 'Autorización de traslado entre planteles y firma de acuerdo';

  const dateStr = permit.createdAt
    ? new Date(permit.createdAt).toLocaleDateString('es-MX', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : new Date().toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });

  const isAdult = permit.participantType === 'adult';
  const mainParagraph = buildLegalClauseText(permit, settings);
  const w = window.open('', '_blank', 'width=860,height=980');
  if (!w) return;

  w.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)} · ${esc(permit.studentName || '')}</title>
  <style>
    @page { size: letter portrait; margin: 0.65in; }
    * { box-sizing: border-box; font-family: "Segoe UI", system-ui, sans-serif; }
    body { margin: 0; color: #1e293b; font-size: 12.5px; line-height: 1.55; }
    .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #2B3890; padding-bottom: 10px; margin-bottom: 16px; }
    .hdr img { height: 50px; width: auto; object-fit: contain; }
    h1 { text-align: center; font-size: 16px; font-weight: 900; color: #1A235A; margin: 8px 0 4px; text-transform: uppercase; }
    .date { text-align: right; font-size: 12px; color: #475569; margin-bottom: 14px; }
    p { text-align: justify; margin: 0 0 12px; }
    .sig-row { display: flex; justify-content: space-between; align-items: flex-end; gap: 24px; margin-top: 24px; }
    .sig-box { flex: 1; text-align: center; }
    .sig-box img { max-height: 85px; max-width: 240px; object-fit: contain; display: block; margin: 0 auto 4px; }
    .sig-line { border-top: 1px solid #334155; padding-top: 4px; font-size: 11.5px; font-weight: 700; }
    .ine-box { width: 210px; text-align: center; border: 1px solid #cbd5e1; border-radius: 10px; padding: 6px; background: #f8fafc; }
    .ine-box img { width: 100%; max-height: 120px; object-fit: contain; border-radius: 6px; }
    .ine-box span { display: block; font-size: 9.5px; color: #64748b; margin-top: 4px; font-weight: 700; }
    .emg { margin-top: 18px; border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 10px; padding: 10px 14px; font-size: 11.5px; }
    .foot { margin-top: 12px; font-size: 10px; color: #64748b; text-align: center; }
  </style>
</head>
<body>
  <div class="hdr">
    <img src="${origin}/assets/logo-esfer.webp" alt="ESFER Salesianos" />
    <div style="text-align:center;">
      <div style="font-size:11px;font-weight:800;color:#2B3890;">FOLIO: ${esc(permit.permitCode || permit.id)}</div>
      <div style="font-size:10px;color:#64748b;">Departamento de Pastoral · Chihuahua, Chih.</div>
    </div>
    <img src="${origin}/assets/logo-pastoral.webp" alt="Pastoral" />
  </div>

  <h1>${esc(title)}</h1>
  <div class="date">Chihuahua, Chihuahua, a ${esc(dateStr)}</div>

  <p><strong><em>A quien corresponda:</em></strong></p>
  <p>${esc(mainParagraph)}</p>
  ${
    (settings.customLegalNote || permit.customLegalNote || '').trim()
      ? `<p><strong>Nota / Disposición adicional:</strong> ${esc((settings.customLegalNote || permit.customLegalNote).trim())}</p>`
      : ''
  }

  <p>${
    isAdult
      ? 'Por lo que manifiesto expresamente, por mi propio derecho y como mayor de edad, que conozco los riesgos que dicha experiencia implica, sabiendo que pueden ocurrir accidentes, y con pleno consentimiento participo en la misma, <strong>deslindando así de toda responsabilidad a los organizadores del evento, a la escuela ESFER Salesianos y a la “Congregación Salesiana de San Juan Bosco Provincia de Cristo Rey y María Auxiliadora AR”</strong>, así como a cualquiera de sus representantes legales ante cualquier situación adversa que pudiera suceder durante la realización de dicha experiencia.'
      : 'Por lo que manifestamos expresamente, como sus padres y/o tutores, que conocemos los riesgos que dicha experiencia implica, sabiendo que pueden ocurrir accidentes, y con pleno consentimiento autorizamos el traslado y participación en las actividades, <strong>deslindando así de toda responsabilidad a los organizadores del evento, a la escuela ESFER Salesianos y a la “Congregación Salesiana de San Juan Bosco Provincia de Cristo Rey y María Auxiliadora AR”</strong>, así como a cualquiera de sus representantes legales ante cualquier situación adversa que pudiera suceder durante la realización de dicha experiencia.'
  }</p>

  <p><strong>POR ELLO ${isAdult ? 'DECLARO' : 'DECLARAMOS'}:</strong><br/>
  ${
    isAdult
      ? 'Bajo protesta de decir verdad que soy mayor de edad, conozco el convenio y reglamento relacionado con la experiencia, y acepto participar libremente en la misma.'
      : 'Bajo protesta de decir verdad que somos los padres y/o tutores del(a) menor amparado(a) en la presente carta y que conocemos el convenio relacionado con la experiencia; por dichas razones, aceptamos que nuestro(a) hijo(a) participe de la misma.'
  }</p>

  <div class="sig-row">
    <div class="sig-box">
      <div style="font-weight:800;font-size:11px;margin-bottom:6px;">ATENTAMENTE:</div>
      ${permit.signatureDataUrl ? `<img src="${permit.signatureDataUrl}" alt="Firma digital" />` : '<div style="height:60px;"></div>'}
      <div class="sig-line">${esc(isAdult ? permit.studentName || '' : permit.parentName || '')}<br/>${isAdult ? 'Nombre y Firma del Participante (Mayor de edad)' : 'Nombre y Firma del Padre, Madre o Tutor'}</div>
    </div>
    ${
      permit.inePhotoDataUrl
        ? `<div class="ine-box"><img src="${permit.inePhotoDataUrl}" alt="INE" onload="setTimeout(()=>window.print(),250)" /><span>Identificación adjunta (uso exclusivo Pastoral)</span></div>`
        : ''
    }
  </div>

  <div class="emg">
    ${
      isRetiro && (permit.allergies || permit.authorizedPickup || settings.askImageConsent !== false)
        ? `<div style="margin-bottom:8px;padding-bottom:8px;border-bottom:1px solid #cbd5e1;">
            ${permit.allergies ? `<strong>Alergias / Cuidados médicos:</strong> ${esc(permit.allergies)}<br/>` : ''}
            ${
              !isAdult && permit.authorizedPickup
                ? `<strong>Personas autorizadas para recoger al alumno:</strong> ${esc(permit.authorizedPickup)}<br/>`
                : ''
            }
            ${
              settings.askImageConsent !== false && permit.askImageConsent !== false
                ? `<strong>Autorización de uso de imagen institucional:</strong> ${permit.imageConsent === false ? 'NO autorizo' : 'SÍ autorizo'}`
                : ''
            }
          </div>`
        : ''
    }
    <strong>En caso de emergencia favor de contactar a:</strong><br/>
    Nombre: ${esc(permit.emergencyContactName || '—')} &nbsp;·&nbsp; Teléfono / Celular: ${esc(permit.emergencyPhone || '—')}<br/>
    Correo de confirmación: ${esc(permit.parentEmail || '—')}
  </div>

  <div class="foot">
    Documento firmado digitalmente vía Portal Pastoral ESFER Salesianos · ${esc(permit.createdAt || '')}
  </div>
  ${!permit.inePhotoDataUrl ? '<script>setTimeout(()=>window.print(),250)</script>' : ''}
</body>
</html>`);
  w.document.close();
}
