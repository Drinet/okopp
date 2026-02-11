let extractedData = null;

document.addEventListener('DOMContentLoaded', () => {
  const extractBtn = document.getElementById('extractBtn');
  const copyBtn = document.getElementById('copyBtn');
  const output = document.getElementById('output');
  const status = document.getElementById('status');

  extractBtn.addEventListener('click', extractOdds);
  copyBtn.addEventListener('click', copyToClipboard);
});

async function extractOdds() {
  const extractBtn = document.getElementById('extractBtn');
  const copyBtn = document.getElementById('copyBtn');
  const output = document.getElementById('output');
  const status = document.getElementById('status');

  extractBtn.disabled = true;
  extractBtn.textContent = 'Extracting...';

  showStatus('Extracting betting data...', 'info');

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: extractBettingData,
    });

    if (results && results[0] && results[0].result) {
      extractedData = results[0].result;

      if (extractedData.bets && extractedData.bets.length > 0) {
        output.textContent = JSON.stringify(extractedData, null, 2);
        copyBtn.disabled = false;
        showStatus(`Successfully extracted ${extractedData.bets.length} bets!`, 'success');
      } else {
        output.textContent = JSON.stringify(extractedData, null, 2);
        showStatus('No betting data found on this page', 'error');
      }
    } else {
      showStatus('Failed to extract data from page', 'error');
      output.textContent = '';
    }
  } catch (error) {
    showStatus('Error: ' + error.message, 'error');
    output.textContent = '';
    console.error('Extraction error:', error);
  } finally {
    extractBtn.disabled = false;
    extractBtn.textContent = 'Extract Odds';
  }
}

function extractBettingData() {
  const bets = [];

  function extractText(element) {
    return element ? element.textContent.trim() : '';
  }

  function cleanBetName(text) {
    return text.replace(/[\d.]+/g, '').trim();
  }

  function isValidOdds(odds) {
    return !isNaN(odds) && odds >= 1.01 && odds <= 100;
  }

  function extractOdds(text) {
    const match = text.match(/(\d+\.?\d*)/);
    return match ? parseFloat(match[1]) : null;
  }

  function isInViewport(element) {
    if (!element.offsetParent) return false;
    const rect = element.getBoundingClientRect();
    return rect.top < window.innerHeight && rect.bottom > 0;
  }

  const buttons = document.querySelectorAll('button:not([aria-label*="scroll"]):not([aria-label*="menu"])');

  buttons.forEach(button => {
    if (!isInViewport(button)) return;

    const buttonText = extractText(button);
    const odds = extractOdds(buttonText);

    if (odds && isValidOdds(odds)) {
      const betName = cleanBetName(buttonText);

      if (betName && betName.length > 1 && betName.length < 100) {
        const isDuplicate = bets.some(bet =>
          Math.abs(bet.odds - odds) < 0.01 && bet.name.toLowerCase() === betName.toLowerCase()
        );

        if (!isDuplicate) {
          bets.push({
            name: betName,
            odds: odds,
            raw_text: `${betName} ${odds}`
          });
        }
      }
    }
  });

  if (bets.length === 0) {
    const allElements = document.querySelectorAll('div, span, p, li, td');

    allElements.forEach(element => {
      if (!isInViewport(element)) return;

      const text = extractText(element);
      const odds = extractOdds(text);

      if (odds && isValidOdds(odds) && text.length < 150) {
        const betName = cleanBetName(text);

        if (betName && betName.length > 1 && betName.length < 100 && text.length > 3) {
          const isDuplicate = bets.some(bet =>
            Math.abs(bet.odds - odds) < 0.01 && bet.name.toLowerCase() === betName.toLowerCase()
          );

          if (!isDuplicate && !betName.match(/^\d+$/) && betName.match(/[a-zA-Z]/)) {
            bets.push({
              name: betName,
              odds: odds,
              raw_text: text
            });
          }
        }
      }
    });
  }

  const uniqueBets = [];
  const seen = new Set();

  bets.forEach(bet => {
    const key = `${bet.name.toLowerCase()}_${bet.odds.toFixed(2)}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueBets.push(bet);
    }
  });

  return {
    extracted_at: new Date().toISOString(),
    url: window.location.href,
    total_bets: uniqueBets.length,
    bets: uniqueBets
  };
}

function copyToClipboard() {
  const copyBtn = document.getElementById('copyBtn');
  const status = document.getElementById('status');

  if (!extractedData) {
    showStatus('No data to copy', 'error');
    return;
  }

  const jsonText = JSON.stringify(extractedData, null, 2);

  navigator.clipboard.writeText(jsonText).then(() => {
    const originalText = copyBtn.textContent;
    copyBtn.textContent = 'Copied!';
    showStatus('JSON copied to clipboard!', 'success');

    setTimeout(() => {
      copyBtn.textContent = originalText;
    }, 2000);
  }).catch(err => {
    showStatus('Failed to copy: ' + err.message, 'error');
  });
}

function showStatus(message, type) {
  const status = document.getElementById('status');
  status.textContent = message;
  status.className = `status ${type}`;
}
