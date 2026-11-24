import sys
sys.path.insert(0, 'interview-service')
import asyncio, uuid
from app.ai.evaluator import InterviewEvaluator

async def re_evaluate():
    sid = uuid.UUID('b4d9ac40-e35a-4334-b452-016f67a82514')
    evaluator = InterviewEvaluator()
    print('Starting re-evaluation for session:', sid)
    report = await evaluator.evaluate_session(sid)
    print('Re-evaluation completed successfully!')
    print('Overall Score:', report.get('overall_score'))
    print('Verdict:', report.get('verdict'))
    print('Summary:', report.get('summary'))
    print('Evidences count:', len(report.get('evidences', [])))
    for ev in report.get('evidences', []):
        print('  *', ev['skill_name'], f'(Turn #{ev.get("turn_index")}):', ev['claim'], f'"{ev.get("evidence_quote")}"')

if __name__ == '__main__':
    asyncio.run(re_evaluate())
