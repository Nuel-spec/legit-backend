// This gate deliberately fails until a live transactional email adapter is approved and implemented.
process.stderr.write('BLOCKED: transactional email provider, authenticated sender and real delivery acceptance are not configured. Local fake mail is not provider evidence.\n');
process.exitCode = 1;
