import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location('publication',Path(__file__).resolve().parents[1]/'scripts/build-prepared-release.py')
publication=importlib.util.module_from_spec(spec);spec.loader.exec_module(publication)


class PublicationTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.data=Path(self.tmp.name)
        for folder in ['cardland-public','cardland-library/records','cardland-library/personas','cardland-library/media','cardland-preparation/checks']:
            (self.data/folder).mkdir(parents=True,exist_ok=True)
        self.old={'id':'cl-old','name':'Keep operator catalog metadata'}
        self.write('cardland-public/site.json',{'characters':[self.old],'slides':[],'videos':[],'assets':[]})
        self.write('cardland-public/personas.json',{'cl-old':{'greeting':'Keep existing greeting'}})
        image=self.data/'cardland-library/media/portrait.png';image.write_bytes(b'fixture image')
        self.record={'sourceId':'new','sourceRecord':{'name':'New role','summary':'A nonsexual adventure','gender':'unspecified'},'review':{'safe':True,'style':'Anime'},'assets':[{'field':'avatar_url','status':'downloaded','path':'media/portrait.png','sha256':hashlib.sha256(image.read_bytes()).hexdigest()}]}
        self.write('cardland-library/records/new.json',self.record)
        self.write('cardland-library/personas/new.json',{**{k:k+' unique fictional story details' for k in ['background','personality','speech','greeting']},'levelHints':['Level '+str(i) for i in range(5)]})
        self.write('cardland-preparation/checks/new.json',{'category':'non_explicit'})

    def tearDown(self):self.tmp.cleanup()
    def write(self,name,value):(self.data/name).write_text(json.dumps(value),encoding='utf8')

    def test_adds_complete_role_without_rewriting_existing_entries(self):
        site,personas,report=publication.build(self.data)
        self.assertEqual(site['characters'][0],self.old)
        self.assertEqual(personas['cl-old']['greeting'],'Keep existing greeting')
        self.assertEqual(report['newPublishedIds'],['cl-new'])
        self.assertIn('A nonsexual adventure',personas['cl-new']['prompt'])
        self.assertEqual(personas['cl-new']['fields']['level5'],'Level 4')

    def test_unresolved_content_review_never_publishes(self):
        self.write('cardland-preparation/checks/new.json',{'category':'uncertain'})
        self.assertEqual(publication.build(self.data)[2]['newPublishedIds'],[])

    def test_pending_portrait_never_publishes(self):
        self.record['assets'][0]['status']='pending_human_visual_review'
        self.write('cardland-library/records/new.json',self.record)
        self.assertEqual(publication.build(self.data)[2]['newPublishedIds'],[])

    def test_tampered_asset_aborts_batch(self):
        (self.data/'cardland-library/media/portrait.png').write_bytes(b'tampered')
        with self.assertRaisesRegex(ValueError,'hash mismatch'):publication.build(self.data)


if __name__=='__main__':unittest.main()
